import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['focusbound/reporter', { requireComplete: true }]],
  use: { browserName: 'chromium' },
});
