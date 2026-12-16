# Changelog

## 1.0.2 (with the support page)

- The Sponsor link (VS Code Extensions view, Marketplace, Open VSX) and the README point to a pay-what-you-want support page: https://arvtek.gumroad.com/l/support. It replaces the GitHub Sponsors link, which led nowhere. No code change.

## 1.0.1 (16 December 2026)

- Removed the Sponsor link (it pointed to a GitHub Sponsors page that does not exist).

## 1.0.0 (December 2026)
First release of the maintained fork of `rvest.vs-code-prettier-eslint` (last release 6.0.0, February 2024).
- ESLint 9 and 10 flat config (`eslint.config.js/mjs/cjs/ts`): ESLint now runs from the config's folder, so its fixes are
  applied (upstream #270) and files in `ignores` are left alone.
- Prettier 3 and ESLint 8 (`.eslintrc`) still work.
- No need to install `prettier-eslint` in the project: a bundled copy is used when it is missing (upstream #273
  "Cannot find module 'prettier-eslint'"). The project's own copy still wins when it can drive the project's ESLint.
- Formatting runs in a worker thread with a timeout, never on the extension host thread (upstream #272, #276, #284,
  #287, #290 "Extension causes high cpu load", #278 extension host crash on bulk file operations).
- `for await`, async generators and other modern syntax parse (upstream #277).
- TypeScript (`.ts/.tsx/.mts/.cts`), Vue and Svelte files get ESLint fixes with flat config.
- Clear messages: ESLint 9 with only an `.eslintrc`, ESLint older than 8, syntax errors (shown once, details in the
  Output panel "Prettier ESLint").
- One-click switch from the original: the command "Use (Maintained) as the default formatter" rewrites every
  `editor.defaultFormatter` that points at `rvest.vs-code-prettier-eslint`. Settings (`vs-code-prettier-eslint.*`)
  carry over unchanged.
- New settings: `useBundled`, `prettierEslintPath` (upstream PR #269/#291), `timeout`.
