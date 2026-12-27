import { test } from '@playwright/test';
import { defineDialogContract } from 'a11y-behavior';

const contract = defineDialogContract({ component: 'cli-dialog', profile: { implementation: 'custom' }, timeout: 500, screenshotOnFailure: true });

for (const scenario of contract.scenarios.filter(({ id }) => id === 'escape')) {
  test(scenario.title, async ({ page }, testInfo) => {
    // The defect goes away on a retry, to observe how retries are reported.
    const defect = testInfo.retry === 0 ? 'no-escape' : '';
    await scenario.run(testInfo, {
      page,
      prepare: async () => {
        await page.goto(`/fixtures/dialog.html?defect=${defect}`);
      },
      trigger: page.locator('#open'),
      dialog: page.locator('#profile'),
      tabStops: [page.locator('#profile-name'), page.locator('#profile-nested'), page.locator('#profile-close')],
    });
  });
}
