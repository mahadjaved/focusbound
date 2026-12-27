import { defineConfig, devices } from '@playwright/test';

const browserTests = ['detector/**/*.spec.ts', 'integration/**/*.spec.ts'];

export default defineConfig({
  testDir: './tests',
  // A detector that needs a retry to be right is wrong.
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  timeout: 30_000,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: { command: 'node fixtures/server.mjs', url: 'http://127.0.0.1:4173/fixtures/dialog.html', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'unit', testMatch: 'unit/**/*.spec.ts' },
    // Runs Playwright as a child process against tests/cli/project, using the built package.
    { name: 'cli', testMatch: 'cli/*.spec.ts', timeout: 60_000 },
    { name: 'chromium', testMatch: browserTests, use: devices['Desktop Chrome'] },
    { name: 'firefox', testMatch: browserTests, use: devices['Desktop Firefox'] },
    { name: 'webkit', testMatch: browserTests, use: devices['Desktop Safari'] },
  ],
});
