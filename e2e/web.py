"""End-to-end in a real VS Code (web server build + Chromium via Playwright), for machines without GTK.

Usage: python3 e2e/web.py --vsix X.vsix --formatter arvtekearn.prettier-eslint-maintained --fixture /tmp/pe-fixtures/flat9
  [--server /tmp/vsserver/vscode-server-linux-x64-web] [--port 8131] [--expect fixed|broken]
The fixture must already be npm-installed (npm run fixtures). It is copied to a fresh workspace, the .vsix installed in a
fresh extensions dir, the server started, then for each file: open, "Format Document", save, compare the file on disk.
--expect broken runs the same checks against another formatter (e.g. the original rvest 6.0.0) and reports what fails.
Prints PASS/FAIL per check and the notifications seen; exits 1 on a FAIL (with --expect fixed)."""
import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("--vsix", required=True)
ap.add_argument("--formatter", required=True)
ap.add_argument("--fixture", required=True)
ap.add_argument("--server", default="/tmp/vsserver/vscode-server-linux-x64-web")
ap.add_argument("--port", type=int, default=8131)
ap.add_argument("--expect", choices=["fixed", "broken"], default="fixed")
ap.add_argument("--shot", default="")
a = ap.parse_args()

with socket.socket() as s:
    if s.connect_ex(("127.0.0.1", a.port)) == 0:
        sys.exit(f"port {a.port} is already in use: pick another with --port")

root = tempfile.mkdtemp(prefix="pe-e2e-")
ws = os.path.join(root, "ws")
shutil.copytree(a.fixture, ws, symlinks=True)
os.makedirs(os.path.join(ws, ".vscode"), exist_ok=True)
with open(os.path.join(ws, ".vscode", "settings.json"), "w") as f:
    json.dump({"editor.defaultFormatter": a.formatter, "editor.formatOnSave": False,
               "files.autoSave": "off", "workbench.startupEditor": "none"}, f)
code = os.path.join(a.server, "bin", "code-server")
common = ["--extensions-dir", os.path.join(root, "ext"), "--server-data-dir", os.path.join(root, "data")]
subprocess.run([code, *common, "--install-extension", os.path.abspath(a.vsix)], check=True, capture_output=True)
srv = subprocess.Popen([code, *common, "--host", "127.0.0.1", "--port", str(a.port), "--without-connection-token",
                        "--accept-server-license-terms"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# file -> (expected text after Format Document + save, what it shows)
EXPECTED_JS = open(os.path.join(os.path.dirname(__file__), "expected", "flat9-input.js")).read()
CASES = [
    ("input.js", EXPECTED_JS, "input.js: Prettier + ESLint --fix applied with ESLint 9 flat config (#270, #273, #277)"),
    ("style.css", "a {\n  color: red;\n  background: blue;\n}\n", "style.css: formatted by Prettier"),
    ("generated/gen.js", None, "generated/gen.js: left alone (eslint.config ignores)"),
]
results, notes = [], set()


def check(name, ok, detail=""):
    results.append(("PASS " if ok else "FAIL ") + name + ("" if ok else f": {detail[:300]!r}"))


def collect_notifications(pg):
    for t in pg.locator(".notification-list-item-message").all_inner_texts():
        notes.add(t.strip()[:200])


try:
    for _ in range(60):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", a.port)) == 0:
                break
        time.sleep(0.5)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        pg = b.new_page(viewport={"width": 1500, "height": 950})
        pg.goto(f"http://127.0.0.1:{a.port}/?folder={ws}")
        pg.wait_for_selector(".monaco-workbench", timeout=90000)
        time.sleep(6)
        # Trust the folder (the extension needs a trusted workspace): wait for the Restricted Mode banner, open the
        # trust editor from it and press "Trust".
        for _ in range(20):
            yes = pg.get_by_role("button", name="Yes, I trust the authors")
            if yes.count():
                yes.first.click(); time.sleep(3)
            if pg.locator(".statusbar-item", has_text="Restricted Mode").count():
                break
            time.sleep(1)
        for _ in range(3):
            if not pg.locator(".statusbar-item", has_text="Restricted Mode").count():
                break
            pg.locator(".statusbar-item", has_text="Restricted Mode").first.click(); time.sleep(3)
            btn = pg.locator(".workspace-trust-editor .monaco-button", has_text="Trust").first
            if btn.count():
                btn.click(); time.sleep(4)
            else:
                pg.screenshot(path=os.path.join(tempfile.gettempdir(), "pe-trust.png"))
        check("workspace trusted", not pg.locator(".statusbar-item", has_text="Restricted Mode").count(), "Restricted Mode")
        while pg.locator(".monaco-modal-editor-block").count():
            pg.keyboard.press("Escape"); time.sleep(1)
        pg.keyboard.press("Control+k"); pg.keyboard.press("w"); time.sleep(1)  # close the trust editor
        for rel, want, label in CASES:
            if not os.path.exists(os.path.join(ws, rel)):
                continue
            before = open(os.path.join(ws, rel)).read()
            pg.keyboard.press("Control+p"); time.sleep(1)
            pg.keyboard.type(rel); time.sleep(1.5); pg.keyboard.press("Enter"); time.sleep(3)
            pg.click(".monaco-editor .view-lines"); time.sleep(0.5)
            pg.keyboard.press("F1"); time.sleep(0.8)
            pg.keyboard.type("Format Document"); time.sleep(1)
            pg.keyboard.press("Enter")
            time.sleep(12 if rel == "input.js" else 6)  # first format loads ESLint + Prettier in the worker
            collect_notifications(pg)
            pg.keyboard.press("Control+s"); time.sleep(2)
            after = open(os.path.join(ws, rel)).read()
            check(label, after == (before if want is None else want), after)
            pg.keyboard.press("Control+k"); pg.keyboard.press("w"); time.sleep(1)
        collect_notifications(pg)
        if a.shot:
            pg.keyboard.press("Control+p"); pg.keyboard.type("input.js"); time.sleep(1); pg.keyboard.press("Enter")
            time.sleep(2)
            pg.screenshot(path=a.shot)
        b.close()
finally:
    srv.terminate()
    try:
        srv.wait(10)
    except subprocess.TimeoutExpired:
        srv.kill()
    for pid in os.listdir("/proc"):  # the server's own node children (no pkill here)
        try:
            cmd = open(f"/proc/{pid}/cmdline", "rb").read() if pid.isdigit() else b""
            if cmd.startswith(code.rsplit("/bin/", 1)[0].encode()) and root.encode() in cmd:
                os.kill(int(pid), 15)
        except (OSError, ProcessLookupError):
            pass

print(f"formatter {a.formatter}, fixture {os.path.basename(a.fixture)}")
print("\n".join(results))
print("notifications:", sorted(notes) or "none")
for d, _, files in os.walk(os.path.join(root, "data", "logs")):  # the extension's Output channel, as VS Code logs it
    for name in files:
        if "Prettier" in name or name in ("exthost.log", "remoteexthost.log"):
            text = open(os.path.join(d, name), errors="replace").read().strip()
            print(f"output channel {name}:", "\n  " + "\n  ".join(text.splitlines()[-12:]) if text else "empty")
shutil.rmtree(root, ignore_errors=True)
failed = any(r.startswith("FAIL") for r in results)
sys.exit(1 if failed and a.expect == "fixed" else 0)
