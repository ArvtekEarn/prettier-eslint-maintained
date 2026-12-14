export default [
  { ignores: ['generated/**'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    rules: { quotes: ['error', 'single'], semi: ['error', 'never'], 'no-var': 'error', 'prefer-const': 'error' },
  },
]
