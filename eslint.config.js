import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'src-tauri/target/**', 'src-tauri/gen/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser },
    },
  },
  // shadcn-vue primitives use their library's established component names.
  { files: ['src/components/ui/**/*.vue'], rules: { 'vue/multi-word-component-names': 'off' } },
  {
    files: ['src/**/*.{ts,vue}'],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: '^(?:\\.{1,2}(?:/|$)|/|src/|[A-Za-z]:[/\\\\])',
          message: 'Use the @/ alias for internal src imports.',
        }],
      }],
    },
  },
  { files: ['vite.config.ts', 'eslint.config.js'], languageOptions: { globals: globals.node } },
)
