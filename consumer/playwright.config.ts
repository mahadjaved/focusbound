import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['a11y-behavior/reporter', { requireComplete: true }]],
  use: { browserName: 'chromium' },
});
