// Copies test/fixtures/* to a folder outside this repo (so the extension's own node_modules can't leak into module
// resolution) and runs npm install in each. Prints the folder. FIXTURES_DIR overrides the default (<tmp>/pe-fixtures).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures');
export const FIXTURES_DIR = process.env.FIXTURES_DIR || path.join(os.tmpdir(), 'pe-fixtures');

export function prepare({ install = true, quiet = false } = {}) {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const from = path.join(src, name);
    const to = path.join(FIXTURES_DIR, name);
    fs.cpSync(from, to, { recursive: true });
    const pj = path.join(to, 'package.json');
    if (!install || !fs.existsSync(pj)) continue;
    const want = JSON.stringify(JSON.parse(fs.readFileSync(pj, 'utf8')).devDependencies);
    const stamp = path.join(to, 'node_modules', '.fixture-stamp');
    if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === want) continue;
    if (!quiet) console.error(`npm install in ${to}`);
    execSync('npm install --no-audit --no-fund --loglevel=error', { cwd: to, stdio: quiet ? 'ignore' : 'inherit' });
    fs.writeFileSync(stamp, want);
  }
  return FIXTURES_DIR;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(prepare());
