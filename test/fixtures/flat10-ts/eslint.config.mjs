import tseslint from 'typescript-eslint'
export default [ { ignores: ['gen/**'] },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: { quotes: ['error', 'single'], semi: ['error', 'always'], 'prefer-const': 'error', '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'as' }] },
  },
]
