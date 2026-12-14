const test = require('node:test');
const assert = require('node:assert');
const { findOldDefaults, OLD_ID, NEW_ID } = require('../../src/migrate');

test('finds the old id in plain and per-language settings, at every level', () => {
  const data = {
    null: { globalValue: OLD_ID, workspaceValue: 'esbenp.prettier-vscode' },
    javascript: { workspaceLanguageValue: OLD_ID, globalValue: OLD_ID },
    typescript: { globalLanguageValue: NEW_ID },
    vue: { workspaceFolderLanguageValue: OLD_ID },
  };
  const hits = findOldDefaults((lang) => data[lang], ['javascript', 'typescript', 'vue', 'css']);
  assert.deepStrictEqual(hits, [
    { languageId: null, target: 'global' },
    { languageId: 'javascript', target: 'workspace' },
    { languageId: 'vue', target: 'workspaceFolder' },
  ]);
});

test('nothing to migrate', () => {
  assert.deepStrictEqual(findOldDefaults(() => undefined, ['javascript']), []);
});
