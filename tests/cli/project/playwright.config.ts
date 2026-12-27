import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  outputDir: process.env.CLI_OUTPUT + '/results',
  workers: 2,
  reporter: [
    ['line'],
    ['json', { outputFile: process.env.CLI_OUTPUT + '/playwright.json' }],
    ['../../../dist/reporter.js', { outputDir: process.env.CLI_OUTPUT + '/a11y', allowEmpty: process.env.CLI_ALLOW_EMPTY === '1' }],
  ],
  use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium' },
});
