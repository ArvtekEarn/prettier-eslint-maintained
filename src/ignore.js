// .prettierignore / .eslintignore matching (nearest file walking up from the formatted file, up to the workspace folder).
const fs = require('fs');
const path = require('path');
const ignore = require('ignore');

const cache = new Map(); // ignore file -> { mtimeMs, matcher }

function findUp(name, fromDir, stopAt) {
  let dir = fromDir;
  const stop = stopAt ? path.resolve(stopAt) : null;
  for (;;) {
    const f = path.join(dir, name);
    if (fs.existsSync(f)) return f;
    if (stop && dir === stop) return null;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function matcherFor(file) {
  const { mtimeMs } = fs.statSync(file);
  const hit = cache.get(file);
  if (hit && hit.mtimeMs === mtimeMs) return hit.matcher;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n|\r/).filter((l) => l.trim());
  const matcher = ignore().add(lines);
  cache.set(file, { mtimeMs, matcher });
  return matcher;
}

/** True when `filePath` is matched by the nearest `ignoreFileName` between its folder and `workspaceDir`. */
function isFilePathMatchedByIgnore(filePath, workspaceDir, ignoreFileName) {
  const abs = path.resolve(filePath);
  const file = findUp(ignoreFileName, path.dirname(abs), workspaceDir);
  if (!file) return false;
  const rel = path.relative(path.dirname(file), abs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  return matcherFor(file).ignores(rel.split(path.sep).join('/'));
}

module.exports = { isFilePathMatchedByIgnore, findUp };
