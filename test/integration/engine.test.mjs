// Formats real projects (ESLint 8 / 9 / 10, flat and legacy config, Prettier 3) through the engine the worker runs.
// The fixtures are copied outside the repo and npm-installed first (scripts/fixtures.mjs).
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { prepare } from '../../scripts/fixtures.mjs';
import { format, plan } from '../../src/engine.mjs';

const F = prepare({ quiet: true });
const run = (rel, extra = {}) => {
  const filePath = path.join(F, rel);
  return format({ text: fs.readFileSync(filePath, 'utf8'), filePath, workspaceDir: path.join(F, rel.split('/')[0]), ...extra });
};

const FIXED_JS_NO_SEMI = `const a = 'x'
const b = [1, 2, 3]
function f() {
  const c = a + b
  return c
}
async function main(g) {
  for await (const v of g()) {
    console.log(v, f())
  }
}
main(async function* () {
  yield 1
})
`;

test('ESLint 9 flat config: ESLint --fix runs after Prettier (upstream #270), for await parses (#277)', async () => {
  const r = await run('flat9/input.js');
  assert.strictEqual(r.output, FIXED_JS_NO_SEMI);
  assert.match(r.plan, /prettier-eslint 17\.\d+\.\d+ \(bundled\); ESLint 9\.39\.2 \(project\); Prettier 3\.10\.3/);
});

test('works without prettier-eslint installed in the project (upstream #273 "Cannot find module")', async () => {
  const p = plan({ filePath: path.join(F, 'flat9/input.js') });
  assert.strictEqual(p.prettierEslint.source, 'bundled');
});

test('files ignored by eslint.config `ignores` and by .prettierignore are left alone', async () => {
  const gen = await run('flat9/generated/gen.js');
  assert.strictEqual(gen.ignored, 'eslint.config ignores');
  assert.strictEqual(gen.output, fs.readFileSync(path.join(F, 'flat9/generated/gen.js'), 'utf8'));
  const vendor = await run('flat9/vendor/lib.js');
  assert.strictEqual(vendor.ignored, '.prettierignore');
});

test('a file no flat config object matches (CSS) is still formatted by Prettier', async () => {
  const r = await run('flat9/style.css');
  assert.strictEqual(r.output, 'a {\n  color: red;\n  background: blue;\n}\n');
});

test('ESLint 10 + typescript-eslint flat config fixes .ts files', async () => {
  const r = await run('flat10-ts/input.ts');
  assert.strictEqual(r.output, "const x: number = 1;\nconst y = 's' as string;\nexport function f(a: number, b: string): string {\n  return `${a}${b}${x}${y}`;\n}\n");
  assert.match(r.plan, /ESLint 10\.17\.0/);
  assert.strictEqual((await run('flat10-ts/gen/gen.ts')).ignored, 'eslint.config ignores');
});

test('project pins prettier-eslint 16 with ESLint 9: auto mode uses the bundled 17 instead of failing', async () => {
  const r = await run('flat9-pe16/input.js');
  assert.strictEqual(r.output, FIXED_JS_NO_SEMI);
  assert.match(r.plan, /17\.\d+\.\d+ \(bundled\)/);
  const never = plan({ filePath: path.join(F, 'flat9-pe16/input.js'), useBundled: 'never' });
  assert.strictEqual(never.prettierEslint.source, 'project');
});

test('ESLint 8 + .eslintrc: the project\'s prettier-eslint 16, or the bundled 16 when absent', async () => {
  for (const [rel, source] of [['legacy8/input.js', 'project'], ['legacy8-bare/input.js', 'bundled (ESLint 8)']]) {
    const r = await run(rel);
    assert.match(r.output, /^var a = 'x'\nvar b = \[1, 2, 3\]\nfunction f\(\) \{\n  const c = a \+ b\n/, rel);
    assert.ok(r.plan.includes(`(${source})`), r.plan);
    assert.match(r.plan, /ESLint 8\.57\.1/);
  }
});

test('no package.json, no ESLint: Prettier defaults, no crash', async () => {
  const r = await run('bare/input.js');
  assert.match(r.output, /^var a = "x";\nvar b = \[1, 2, 3\];\n/);
  assert.match(r.plan, /ESLint: none in project; Prettier: bundled/);
});

test('prettierLast (ESLint --fix first, then Prettier with options read from the ESLint rules) gives the same result', async () => {
  const r = await run('flat9/input.js', { prettierLast: true });
  assert.strictEqual(r.output, FIXED_JS_NO_SEMI);
});

test('ESLint 9 with only an .eslintrc: a clear message instead of "Invalid Options"', async () => {
  const dir = path.join(F, 'flat9-rc');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.eslintrc.json'), '{ "rules": { "semi": "error" } }');
  fs.writeFileSync(path.join(dir, 'a.js'), 'x\n');
  fs.rmSync(path.join(dir, 'node_modules'), { recursive: true, force: true });
  fs.symlinkSync(path.join(F, 'flat9', 'node_modules'), path.join(dir, 'node_modules'));
  await assert.rejects(format({ text: 'x\n', filePath: path.join(dir, 'a.js') }), /only reads flat config.*@eslint\/migrate-config/s);
});

test('a syntax error comes back as an error, not a crash or an emptied file', async () => {
  await assert.rejects(format({ text: 'const = ;\n', filePath: path.join(F, 'flat9/input.js') }), /Unexpected|Parsing error|SyntaxError/);
});
