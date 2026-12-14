// Prettier ESLint (Maintained): VS Code formatter that runs prettier-eslint in a worker thread.
const vscode = require('vscode');
const path = require('path');
const { FormatClient } = require('./client');
const { OLD_ID, NEW_ID, findOldDefaults } = require('./migrate');

const LANGUAGES = [
  'css', 'graphql', 'html', 'javascript', 'javascriptreact', 'json', 'jsonc', 'less', 'markdown', 'mdx', 'scss',
  'svelte', 'typescript', 'typescriptreact', 'vue', 'yaml',
];
const SECTION = 'vs-code-prettier-eslint';

let client;
let output;
const shownErrors = new Set();

function log(line) {
  output.appendLine(`[${new Date().toLocaleTimeString()}] ${line}`);
}

function request(document) {
  const cfg = vscode.workspace.getConfiguration(SECTION, document.uri);
  const folder = vscode.workspace.getWorkspaceFolder(document.uri);
  return {
    req: {
      text: document.getText(),
      filePath: document.uri.fsPath,
      workspaceDir: folder ? folder.uri.fsPath : undefined,
      prettierLast: cfg.get('prettierLast', false),
      useBundled: cfg.get('useBundled', 'auto'),
      prettierEslintPath: cfg.get('prettierEslintPath', ''),
      logLevel: cfg.get('logLevel', 'warn'),
    },
    timeout: Math.max(1000, cfg.get('timeout', 15000)),
  };
}

async function formatDocument(document, token) {
  if (document.uri.scheme !== 'file') {
    log(`Skipped ${document.uri.toString()}: only files on disk can be formatted (ESLint and Prettier read the config next to the file).`);
    return [];
  }
  const version = document.version;
  const { req, timeout } = request(document);
  const started = Date.now();
  try {
    const r = await client.format(req, timeout);
    if (token && token.isCancellationRequested) return [];
    if (document.version !== version) {
      log(`Skipped ${req.filePath}: it changed while formatting.`);
      return [];
    }
    if (r.ignored) {
      log(`${req.filePath} is ignored by ${r.ignored}.`);
      return [];
    }
    log(`Formatted ${path.basename(req.filePath)} in ${Date.now() - started} ms with ${r.plan}`);
    if (r.output === req.text) return [];
    const all = new vscode.Range(document.positionAt(0), document.positionAt(req.text.length));
    return [vscode.TextEdit.replace(all, r.output)];
  } catch (e) {
    log(`Error formatting ${req.filePath}: ${e.message}${e.plan ? `\n  ${e.plan}` : ''}${e.workerStack ? `\n${e.workerStack}` : ''}`);
    const key = e.message.split('\n')[0];
    if (!shownErrors.has(key)) {
      shownErrors.add(key);
      vscode.window.showWarningMessage(`Prettier ESLint: ${key}`, 'Show Output').then((c) => {
        if (c) output.show(true);
      });
    }
    return [];
  }
}

async function useAsDefault() {
  const editor = vscode.workspace.getConfiguration('editor');
  const hits = findOldDefaults((languageId) => (languageId
    ? vscode.workspace.getConfiguration('editor', { languageId }).inspect('defaultFormatter')
    : editor.inspect('defaultFormatter')), LANGUAGES);
  const targets = {
    global: vscode.ConfigurationTarget.Global,
    workspace: vscode.ConfigurationTarget.Workspace,
    workspaceFolder: vscode.ConfigurationTarget.WorkspaceFolder,
  };
  let changed = 0;
  for (const h of hits) {
    if (h.target === 'workspaceFolder') continue; // per-folder values: leave to the user (needs a folder scope)
    const cfg = vscode.workspace.getConfiguration('editor', h.languageId ? { languageId: h.languageId } : undefined);
    await cfg.update('defaultFormatter', NEW_ID, targets[h.target], Boolean(h.languageId));
    changed++;
  }
  if (!hits.length) {
    const scope = vscode.workspace.workspaceFolders ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
    await editor.update('defaultFormatter', NEW_ID, scope);
    changed = 1;
  }
  const old = vscode.extensions.getExtension(OLD_ID);
  const msg = `Prettier ESLint (Maintained) is now the default formatter (${changed} setting${changed === 1 ? '' : 's'} updated).`
    + (old ? ' You can uninstall or disable the original "Prettier ESLint" extension.' : '');
  vscode.window.showInformationMessage(msg);
}

async function offerMigration(context) {
  if (context.globalState.get('migrationOffered')) return;
  const hits = findOldDefaults((languageId) => (languageId
    ? vscode.workspace.getConfiguration('editor', { languageId }).inspect('defaultFormatter')
    : vscode.workspace.getConfiguration('editor').inspect('defaultFormatter')), LANGUAGES);
  if (!hits.length) return;
  await context.globalState.update('migrationOffered', true);
  const choice = await vscode.window.showInformationMessage(
    'Your settings use the original Prettier ESLint (rvest) as the default formatter. Switch them to the maintained version? Your other settings carry over.',
    'Switch', 'Not now',
  );
  if (choice === 'Switch') await useAsDefault();
}

async function showInfo() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showInformationMessage('Open a file first.');
    return;
  }
  const { req, timeout } = request(editor.document);
  try {
    const r = await client.format({ ...req, planOnly: true }, timeout);
    log(`${req.filePath}: ${r.plan}`);
  } catch (e) {
    log(`${req.filePath}: ${e.message}${e.plan ? `\n  ${e.plan}` : ''}`);
  }
  output.show(true);
}

function activate(context) {
  output = vscode.window.createOutputChannel('Prettier ESLint');
  client = new FormatClient({ log });
  const selector = LANGUAGES.map((language) => ({ language, scheme: 'file' }));
  const provider = {
    provideDocumentFormattingEdits: (doc, _opts, token) => formatDocument(doc, token),
    // Like the original: a range request (format on paste, format selection) formats the whole file.
    provideDocumentRangeFormattingEdits: (doc, _range, _opts, token) => formatDocument(doc, token),
  };
  context.subscriptions.push(
    output,
    { dispose: () => client.dispose() },
    vscode.languages.registerDocumentFormattingEditProvider(selector, provider),
    vscode.languages.registerDocumentRangeFormattingEditProvider(selector, provider),
    vscode.commands.registerCommand('prettierEslintMaintained.useAsDefault', useAsDefault),
    vscode.commands.registerCommand('prettierEslintMaintained.showInfo', showInfo),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(SECTION)) client.restart();
    }),
  );
  // Load prettier/ESLint once in the background so the first save is fast (never blocks the editor).
  const doc = vscode.window.activeTextEditor && vscode.window.activeTextEditor.document;
  if (doc && doc.uri.scheme === 'file' && LANGUAGES.includes(doc.languageId)) {
    const { req, timeout } = request(doc);
    client.format({ ...req, text: '' }, timeout).then(() => log('Worker warmed up.'), () => {});
  }
  offerMigration(context).catch(() => {});
  return { client };
}

function deactivate() {
  if (client) client.dispose();
}

module.exports = { activate, deactivate, LANGUAGES };
