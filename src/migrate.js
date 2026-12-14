// Moving settings from the original extension: which `editor.defaultFormatter` entries point at it.
const OLD_ID = 'rvest.vs-code-prettier-eslint';
const NEW_ID = 'arvtekearn.prettier-eslint-maintained';

const TARGETS = [
  ['globalValue', 'global'],
  ['workspaceValue', 'workspace'],
  ['workspaceFolderValue', 'workspaceFolder'],
];

/**
 * @param {(section: string, languageId?: string) => object|undefined} inspect - returns VS Code's
 *   WorkspaceConfiguration.inspect('editor.defaultFormatter') result for the plain setting or one language.
 * @param {string[]} languages
 * @returns {{languageId: string|null, target: string}[]} every place where the old id is the default formatter
 */
function findOldDefaults(inspect, languages) {
  const hits = [];
  for (const languageId of [null, ...languages]) {
    const info = inspect(languageId) || {};
    for (const [key, target] of TARGETS) {
      const value = languageId ? info[key.replace('Value', 'LanguageValue')] : info[key];
      if (value === OLD_ID) hits.push({ languageId, target });
    }
  }
  return hits;
}

module.exports = { OLD_ID, NEW_ID, findOldDefaults };
