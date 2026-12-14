# End-to-end test in a real VS Code

`web.py` runs the VS Code **web server** build + Chromium (Playwright), so it works on machines without GTK and in CI:
1. `npm run fixtures` (installs ESLint/Prettier in copies of `test/fixtures/*` under `$TMPDIR/pe-fixtures`)
2. download `https://update.code.visualstudio.com/latest/server-linux-x64-web/stable`, untar to `/tmp/vsserver`
3. `npx vsce package --no-yarn`
4. `python3 e2e/web.py --vsix prettier-eslint-maintained-1.0.0.vsix --formatter arvtekearn.prettier-eslint-maintained --fixture /tmp/pe-fixtures/flat9`

It installs the .vsix in a fresh profile, opens a fresh copy of the fixture, trusts it, and for `input.js`, `style.css`,
`generated/gen.js` runs Format Document, saves, and compares the file on disk.

Results 14 Dec 2026 (VS Code server 1.150.0):
- this extension 1.0.0: **4/4 PASS** (trusted; input.js Prettier + ESLint 9 fixes = `expected/flat9-input.js`;
  style.css formatted; gen.js untouched because `eslint.config.mjs` ignores `generated/**`). Screenshot `images/vscode-web-e2e.png`.
- the original `rvest.vs-code-prettier-eslint` 6.0.0 with `--expect broken`: on **flat9** (ESLint 9.39, no
  prettier-eslint in the project) and **flat9-pe16** (ESLint 9.39 + prettier-eslint 16.4.2) Format Document leaves
  input.js and style.css **unchanged, with no notification** (upstream #270, #273, #254). On **legacy8** (ESLint 8.57 +
  prettier-eslint 16.4.2 + .eslintrc) it formats correctly: the original only works on ESLint 8, end-of-life since 5 Oct 2024.
