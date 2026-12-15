# Prettier ESLint (Maintained)

Format JavaScript, TypeScript and friends with **Prettier, then `eslint --fix`**, in one step, on save.
A maintained fork of [Prettier ESLint](https://marketplace.visualstudio.com/items?itemName=rvest.vs-code-prettier-eslint)
(rvest, ~4.9M installs, last release February 2024), not affiliated with its authors.

- **ESLint 9 and 10 flat config** (`eslint.config.js` / `.mjs` / `.cjs` / `.ts`), ESLint 8 with `.eslintrc`
- **Prettier 3**
- **Nothing extra to install**: uses your project's `eslint` and `prettier`; `prettier-eslint` is bundled
- **Never freezes the editor**: formatting runs in a worker thread with a timeout
- Respects `.prettierignore`, `.eslintignore` (ESLint 8) and `ignores` in `eslint.config.*`

## Moving from the original
1. Install this extension.
2. Accept "Switch" in the prompt, or run **Prettier ESLint: Use (Maintained) as the default formatter**.
3. Disable or uninstall the original "Prettier ESLint". Your `vs-code-prettier-eslint.*` settings carry over.

Or set it yourself:
```json
{
  "editor.defaultFormatter": "arvtekearn.prettier-eslint-maintained",
  "editor.formatOnSave": true
}
```

## What formats your file
**Prettier ESLint: Show which prettier-eslint, ESLint and Prettier format this file** prints the versions and the config
it found in the Output panel ("Prettier ESLint").

| Your project | What runs |
|---|---|
| ESLint 9/10 + `eslint.config.*` | bundled prettier-eslint 17, your ESLint and Prettier, from the config's folder |
| ESLint 8 + `.eslintrc*` | your prettier-eslint if installed, else bundled prettier-eslint 16 |
| ESLint 9/10 + only `.eslintrc*` | nothing; a message tells you to migrate (`npx @eslint/migrate-config .eslintrc.json`) or install eslint@8 |
| no ESLint | Prettier only (your Prettier, or the bundled one) |

## Settings
| Setting | Default | |
|---|---|---|
| `vs-code-prettier-eslint.prettierLast` | `false` | Run Prettier after `eslint --fix` |
| `vs-code-prettier-eslint.useBundled` | `auto` | `auto`, `always` or `never` (only the project's prettier-eslint, like the original) |
| `vs-code-prettier-eslint.prettierEslintPath` | `""` | A prettier-eslint folder to use instead (e.g. a global install) |
| `vs-code-prettier-eslint.timeout` | `15000` | Milliseconds before a format is abandoned and the worker restarted |
| `vs-code-prettier-eslint.logLevel` | `warn` | prettier-eslint log level in the Output panel |

Languages: JavaScript, TypeScript, JSX/TSX, Vue, Svelte, JSON, CSS/SCSS/Less, HTML, Markdown/MDX, YAML, GraphQL.
Workspace trust is required (formatting loads code from the workspace: your ESLint config and plugins).

## Issues
[github.com/ArvtekEarn/prettier-eslint-maintained/issues](https://github.com/ArvtekEarn/prettier-eslint-maintained/issues).
If it saves you time, you can [chip in what you like](https://arvtek.gumroad.com/l/support) (pay what you want): it pays for the fixes and for testing each new VS Code release.

MIT. Original extension © Ryan Vest, Rebecca Vest and contributors.
