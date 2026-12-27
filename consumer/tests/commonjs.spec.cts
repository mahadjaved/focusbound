import { expect, test } from '@playwright/test';
import { defineTabsContract, rules } from 'a11y-behavior';
import type { ScenarioReport } from 'a11y-behavior';

test('works from a CommonJS test file and returns findings without throwing', async ({ page }) => {
  expect(rules.length).toBeGreaterThan(0);
  const { scenarios } = defineTabsContract({ component: 'broken-tabs', profile: { activation: 'manual' } });
  const [structure] = scenarios;
  const report: ScenarioReport | undefined = await structure?.evaluate({
    page,
    prepare: () => page.setContent('<button>Before</button><div role="tablist"><button role="tab" id="t" aria-selected="true">One</button></div><div role="tabpanel" aria-labelledby="t">Panel</div>'),
    before: page.getByRole('button', { name: 'Before' }),
    tablist: page.getByRole('tablist'),
    tabs: [{ tab: page.getByRole('tab'), panel: page.getByRole('tabpanel') }],
  });
  expect(report?.outcome).toBe('fail');
  expect(report?.findings.filter((finding) => finding.outcome === 'fail').map((finding) => finding.ruleId)).toEqual(['tabs.tablist-name']);
});
