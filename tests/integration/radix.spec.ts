import { test } from '@playwright/test';
import { defineDialogContract, defineTabsContract } from '../../src/index.js';

const url = '/examples/radix/index.html';

test.describe('Radix Dialog', () => {
  const { scenarios } = defineDialogContract({ component: 'radix-dialog', profile: { implementation: 'custom' } });
  for (const scenario of scenarios) {
    test(scenario.title, async ({ page }, testInfo) => {
      await scenario.run(testInfo, {
        page,
        prepare: async () => {
          await page.goto(url);
        },
        trigger: page.getByRole('button', { name: 'Share document' }),
        dialog: page.getByRole('dialog', { name: 'Share document' }),
        initialFocus: page.getByLabel('Email'),
        tabStops: [page.getByLabel('Email'), page.getByRole('button', { name: 'Done' })],
        closeControl: page.getByRole('button', { name: 'Done' }),
        background: [page.locator('button', { hasText: 'Before tabs' })],
      });
    });
  }
});

for (const activation of ['automatic', 'manual'] as const) {
  test.describe(`Radix Tabs, ${activation}`, () => {
    const { scenarios } = defineTabsContract({ component: `radix-tabs-${activation}`, profile: { activation, homeEnd: true } });
    for (const scenario of scenarios) {
      test(scenario.title, async ({ page }, testInfo) => {
        await scenario.run(testInfo, {
          page,
          prepare: async () => {
            await page.goto(`${url}?activation=${activation}`);
          },
          tablist: page.getByRole('tablist', { name: 'Workspace' }),
          before: page.getByRole('button', { name: 'Before tabs' }),
          tabs: ['Files', 'Activity', 'Settings'].map((name) => ({
            tab: page.getByRole('tab', { name }),
            panel: page.getByRole('tabpanel', { name, includeHidden: true }),
          })),
        });
      });
    }
  });
}
