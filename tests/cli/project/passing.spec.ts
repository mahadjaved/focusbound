import { test as base } from '@playwright/test';
import { defineTabsContract } from 'a11y-behavior';

// A caller-owned fixture, used by prepare().
const test = base.extend<{ mount: (query: string) => Promise<void> }>({
  mount: async ({ page }, use) => {
    await use(async (query) => {
      await page.goto(`/fixtures/tabs.html?${query}`);
    });
  },
});

const contract = defineTabsContract({ component: 'cli-tabs', profile: { activation: 'automatic' } });

for (const scenario of contract.scenarios) {
  test(scenario.title, async ({ page, mount }, testInfo) => {
    await scenario.run(testInfo, {
      page,
      prepare: () => mount(''),
      tablist: page.getByRole('tablist', { name: 'Account sections' }),
      before: page.getByRole('button', { name: 'Before' }),
      tabs: ['Overview', 'Billing', 'Members'].map((name) => ({
        tab: page.getByRole('tab', { name }),
        panel: page.locator(`#panel-${name.toLowerCase()}`),
      })),
    });
  });
}
