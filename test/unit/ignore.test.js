const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isFilePathMatchedByIgnore } = require('../../src/ignore');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pe-ignore-'));
fs.mkdirSync(path.join(root, 'pkg', 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, '.prettierignore'), 'vendor/\n*.min.js\r\n');
fs.writeFileSync(path.join(root, 'pkg', '.prettierignore'), 'dist\n');

test('nearest ignore file wins, patterns relative to it', () => {
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(root, 'pkg', 'dist', 'a.js'), root, '.prettierignore'), true);
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(root, 'pkg', 'a.js'), root, '.prettierignore'), false);
});

test('root patterns, CRLF lines', () => {
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(root, 'vendor', 'x.js'), root, '.prettierignore'), true);
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(root, 'a.min.js'), root, '.prettierignore'), true);
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(root, 'a.js'), root, '.prettierignore'), false);
});

test('stops at the workspace folder and survives no workspace', () => {
  const sub = path.join(root, 'pkg');
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(sub, 'vendor', 'x.js'), sub, '.prettierignore'), false);
  assert.strictEqual(isFilePathMatchedByIgnore(path.join(root, 'vendor', 'x.js'), undefined, '.prettierignore'), true);
});

test('picks up edits to the ignore file', () => {
  const f = path.join(root, 'late.js');
  assert.strictEqual(isFilePathMatchedByIgnore(f, root, '.prettierignore'), false);
  const later = new Date(Date.now() + 5000);
  fs.writeFileSync(path.join(root, '.prettierignore'), 'late.js\n');
  fs.utimesSync(path.join(root, '.prettierignore'), later, later);
  assert.strictEqual(isFilePathMatchedByIgnore(f, root, '.prettierignore'), true);
});
