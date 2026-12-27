import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const node = { console: 'readonly', process: 'readonly', URL: 'readonly' };
const browser = { document: 'readonly', location: 'readonly', URLSearchParams: 'readonly', setTimeout: 'readonly' };

export default tseslint.config(
  { ignores: ['dist/', 'examples/*/build/', 'test-results/', 'playwright-report/', '.consumer-tmp/', 'consumer/', 'tests/cli/project/'] },
  js.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  // Playwright requires an object pattern as the first test argument.
  { files: ['tests/cli/*.ts'], rules: { 'no-empty-pattern': 'off' } },
  { files: ['scripts/**/*.mjs', 'fixtures/server.mjs'], languageOptions: { globals: node } },
  { files: ['fixtures/*.js'], languageOptions: { globals: browser } },
);
