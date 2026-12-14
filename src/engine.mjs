// Picks which prettier-eslint / ESLint / Prettier format a file, and runs it. No VS Code API here (unit-tested in Node).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { isFilePathMatchedByIgnore } from './ignore.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const selfRequire = createRequire(import.meta.url);

export const FLAT_CONFIG_FILES = [
  'eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs',
  'eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts',
];
export const LEGACY_CONFIG_FILES = [
  '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.yaml', '.eslintrc.yml', '.eslintrc.json', '.eslintrc',
];

/** Resolve `request` as if `require`d from a file in `fromFile`'s directory; null when absent. */
export function resolveFrom(fromFile, request) {
  try {
    return createRequire(path.resolve(fromFile)).resolve(request);
  } catch {
    return null;
  }
}

/** Directory of the package that `resolvedFile` belongs to (walks up to the package.json with that name). */
export function packageDir(resolvedFile, name) {
  let dir = path.dirname(resolvedFile);
  for (;;) {
    const pj = path.join(dir, 'package.json');
    if (fs.existsSync(pj)) {
      try {
        if (JSON.parse(fs.readFileSync(pj, 'utf8')).name === name) return dir;
      } catch { /* keep walking */ }
    }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function packageVersion(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version || null;
  } catch {
    return null;
  }
}

export function major(version) {
  const m = /^(\d+)/.exec(version || '');
  return m ? Number(m[1]) : null;
}

/** Nearest ESLint config walking up from the file: { file, dir, flat } or null. Stops at `stopAt` if given. */
export function findEslintConfig(filePath, stopAt) {
  let dir = path.dirname(path.resolve(filePath));
  const stop = stopAt ? path.resolve(stopAt) : null;
  for (;;) {
    for (const name of FLAT_CONFIG_FILES) {
      const f = path.join(dir, name);
      if (fs.existsSync(f)) return { file: f, dir, flat: true };
    }
    for (const name of LEGACY_CONFIG_FILES) {
      const f = path.join(dir, name);
      if (fs.existsSync(f)) return { file: f, dir, flat: false };
    }
    const pj = path.join(dir, 'package.json');
    if (fs.existsSync(pj)) {
      try {
        if (JSON.parse(fs.readFileSync(pj, 'utf8')).eslintConfig) return { file: pj, dir, flat: false };
      } catch { /* ignore */ }
    }
    if (stop && dir === stop) return null;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function bundled(name) {
  const entry = selfRequire.resolve(name);
  return { path: entry, version: packageVersion(packageDir(entry, 'prettier-eslint')) };
}

/**
 * Decide what formats `filePath`.
 * @param {{filePath: string, workspaceDir?: string, useBundled?: 'auto'|'always'|'never', prettierEslintPath?: string}} o
 * @returns {{prettierEslint: {path: string, version: string|null, source: string}, eslint: object|null,
 *   prettier: object|null, config: object|null, cwd: string, legacy: boolean, problem?: string}}
 */
export function plan(o) {
  const { filePath, workspaceDir } = o;
  const useBundled = o.useBundled || 'auto';
  const config = findEslintConfig(filePath);
  const eslintEntry = resolveFrom(filePath, 'eslint');
  const eslintDir = eslintEntry && packageDir(eslintEntry, 'eslint');
  let eslint = eslintEntry ? { path: eslintEntry, version: packageVersion(eslintDir) } : null;
  // An old global ESLint (e.g. Debian's /usr/share/nodejs/eslint 6) with no config in sight: ignore it, Prettier only.
  if (eslint && major(eslint.version) < 8 && !config) eslint = null;
  const prettierEntry = resolveFrom(filePath, 'prettier');
  const prettier = prettierEntry
    ? { path: prettierEntry, version: packageVersion(packageDir(prettierEntry, 'prettier')) } : null;
  // ESLint 9 looks for eslint.config.* from its cwd, so run it from the config's folder (monorepos, nested projects).
  const cwd = config ? config.dir : (workspaceDir || path.dirname(path.resolve(filePath)));
  const eslintMajor = major(eslint && eslint.version);
  const legacy = Boolean(eslint) && eslintMajor !== null && eslintMajor < 9;

  const result = { eslint, prettier, config, cwd, legacy };

  if (o.prettierEslintPath) {
    let p = o.prettierEslintPath;
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = resolveFrom(path.join(p, 'index.js'), p) || p;
    const dir = packageDir(p, 'prettier-eslint');
    return { ...result, prettierEslint: { path: p, version: dir && packageVersion(dir), source: 'setting' } };
  }
  if (useBundled !== 'always') {
    const own = resolveFrom(filePath, 'prettier-eslint');
    const ownVersion = own && packageVersion(packageDir(own, 'prettier-eslint'));
    // prettier-eslint ≤ 16 can't drive ESLint 9/10 ("Invalid Options"): in auto mode use the bundled 17 instead.
    const ownTooOld = own && useBundled === 'auto' && eslintMajor >= 9 && major(ownVersion) < 17;
    if (own && !ownTooOld) {
      return { ...result, prettierEslint: { path: own, version: ownVersion, source: 'project' } };
    }
    if (useBundled === 'never') {
      return { ...result, prettierEslint: null, problem: "prettier-eslint is not installed in this project (setting useBundled is 'never')." };
    }
  }
  if (eslint && eslintMajor !== null && eslintMajor < 8) {
    return { ...result, prettierEslint: null, problem: `ESLint ${eslint.version} is too old: install eslint 8, 9 or 10 in the project.` };
  }
  if (eslint && eslintMajor >= 9 && config && !config.flat) {
    return {
      ...result,
      prettierEslint: null,
      problem: `ESLint ${eslint.version} only reads flat config (eslint.config.js), but this project has ${path.basename(config.file)}. `
        + 'Migrate with "npx @eslint/migrate-config", or install eslint@8 in the project.',
    };
  }
  const pick = legacy ? bundled('prettier-eslint-16') : bundled('prettier-eslint');
  return { ...result, prettierEslint: { ...pick, source: legacy ? 'bundled (ESLint 8)' : 'bundled' } };
}

const parserByExt = {
  '.ts': '@typescript-eslint/parser', '.tsx': '@typescript-eslint/parser', '.mts': '@typescript-eslint/parser',
  '.cts': '@typescript-eslint/parser', '.vue': 'vue-eslint-parser', '.svelte': 'svelte-eslint-parser',
};

async function importPath(p) {
  const mod = await import(path.isAbsolute(p) ? pathToFileURL(p).href : p);
  return mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod;
}

const eslintIgnoreCache = new Map();

/**
 * True when the project's flat ESLint config *explicitly* ignores the file (`ignores` patterns). ESLint 9/10 also call
 * a file "ignored" when no config object matches it (a .css file, a .ts file in a JS-only config): those still get
 * formatted (Prettier only).
 */
async function flatIgnored(eslintPath, cwd, filePath) {
  const key = `${eslintPath}|${cwd}`;
  let eslint = eslintIgnoreCache.get(key);
  if (!eslint) {
    const { ESLint } = await importPath(eslintPath);
    eslint = new ESLint({ cwd });
    eslintIgnoreCache.set(key, eslint);
  }
  if (!(await eslint.isPathIgnored(filePath))) return false;
  const [r] = await eslint.lintText('', { filePath, warnIgnored: true });
  return Boolean(r && r.messages.some((m) => /matching ignore pattern/.test(m.message)));
}

/**
 * Format `text` as the file at `filePath`. Returns { output, ignored?, plan } or throws with a readable message.
 * @param {{text: string, filePath: string, workspaceDir?: string, prettierLast?: boolean, useBundled?: string,
 *   prettierEslintPath?: string, logLevel?: string}} req
 */
export async function format(req) {
  const p = plan(req);
  const info = describe(p);
  if (p.problem) {
    const e = new Error(p.problem);
    e.plan = info;
    throw e;
  }
  if (req.planOnly) return { output: null, plan: info };
  const root = req.workspaceDir || p.cwd;
  if (isFilePathMatchedByIgnore(req.filePath, root, '.prettierignore')) {
    return { output: req.text, ignored: '.prettierignore', plan: info };
  }
  if (p.legacy || p.prettierEslint.source === 'project' && major(p.prettierEslint.version) < 17) {
    if (isFilePathMatchedByIgnore(req.filePath, root, '.eslintignore')) {
      return { output: req.text, ignored: '.eslintignore', plan: info };
    }
  } else if (p.eslint && p.config && p.config.flat && await flatIgnored(p.eslint.path, p.cwd, req.filePath)) {
    return { output: req.text, ignored: 'eslint.config ignores', plan: info };
  }

  const fmt = await importPath(p.prettierEslint.path);
  const formatFn = typeof fmt === 'function' ? fmt : fmt.format;
  const options = {
    text: req.text,
    filePath: req.filePath,
    logLevel: req.logLevel || 'warn',
    prettierLast: Boolean(req.prettierLast),
  };
  // ESLint 9 looks for eslint.config.* from its cwd, not from the file: the original ran it from VS Code's own folder,
  // so flat configs were never found. Run it from the config's folder.
  options.eslintConfig = { cwd: p.cwd };
  const ext = path.extname(req.filePath).toLowerCase();
  if (!p.legacy && major(p.prettierEslint.version) >= 17 && ext) {
    // prettier-eslint 17 lints with overrideConfigFile: true and a config without `files`, so ESLint only "matches"
    // .js/.mjs/.cjs and silently skips --fix on .ts/.tsx/.vue files. Give that config this file's extension.
    options.eslintConfig.overrideConfig = { files: [`**/*${ext}`] };
  }
  if (!['project', 'setting'].includes(p.prettierEslint.source)) {
    // Bundled prettier-eslint: point it at the project's own ESLint and Prettier (it would pick its own otherwise).
    // With none in the project, name the bundled copies: left alone, prettier-eslint would resolve from the file and
    // could pick up an old global install (Debian ships ESLint 6 in /usr/share/nodejs).
    const peRequire = createRequire(p.prettierEslint.path);
    options.eslintPath = p.eslint ? p.eslint.path : peRequire.resolve('eslint');
    options.prettierPath = p.prettier ? p.prettier.path : peRequire.resolve('prettier');
  }
  const parserName = parserByExt[ext];
  if (parserName && !p.legacy && major(p.prettierEslint.version) >= 17) {
    // prettier-eslint 17 imports the parser from its own folder; prefer the project's copy (it finds the project's
    // typescript). A parser set in the user's config still wins.
    const own = resolveFrom(req.filePath, parserName);
    if (own) options.eslintConfig.languageOptions = { parser: await importPath(own) };
  }
  const result = await formatFn(options);
  const output = typeof result === 'string' ? result : result && result.output;
  if (typeof output !== 'string') throw new Error('prettier-eslint returned no text');
  return { output, plan: info };
}

export function describe(p) {
  const pe = p.prettierEslint ? `prettier-eslint ${p.prettierEslint.version || '?'} (${p.prettierEslint.source})` : 'no prettier-eslint';
  const es = p.eslint ? `ESLint ${p.eslint.version} (project)` : 'ESLint: none in project';
  const pr = p.prettier ? `Prettier ${p.prettier.version} (project)` : 'Prettier: bundled';
  const cfg = p.config ? `config ${p.config.file}` : 'no ESLint config found';
  return `${pe}; ${es}; ${pr}; ${cfg}; cwd ${p.cwd}`;
}

export const bundledDir = here;
