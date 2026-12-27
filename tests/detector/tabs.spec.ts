import { expect, test } from '@playwright/test';
import { defineTabsContract } from '../../src/index.js';
import type { TabsAdapter, TabsProfile } from '../../src/index.js';
import { tabs } from '../support/adapters.js';
import { evaluateAll, expectProblems, outcomeOf } from '../support/findings.js';

const define = (profile: TabsProfile, timeout = 600) => defineTabsContract({ component: 'fixture', profile, timeout });
const markDisabled = (base: TabsAdapter, disabled = 1): TabsAdapter => ({ ...base, tabs: base.tabs.map((entry, index) => (index === disabled ? { ...entry, disabled: true } : entry)) });

interface Case {
  query?: string;
  profile?: TabsProfile;
  adapter?: (base: TabsAdapter) => TabsAdapter;
}
const markSecond = (base: TabsAdapter) => markDisabled(base);
const automatic: TabsProfile = { activation: 'automatic' };
const manual: TabsProfile = { activation: 'manual' };

test.describe('supported profiles and valid variations pass', () => {
  const cases: Record<string, Case> = {
    automatic: {},
    manual: { query: 'activation=manual', profile: manual },
    'vertical automatic': { query: 'orientation=vertical', profile: { ...automatic, orientation: 'vertical' } },
    'vertical manual': { query: 'orientation=vertical&activation=manual', profile: { ...manual, orientation: 'vertical' } },
    'right to left': { query: 'dir=rtl', profile: { ...automatic, direction: 'rtl' } },
    'Home and End': { query: 'homeEnd', profile: { ...automatic, homeEnd: true } },
    deletion: { query: 'deletion', profile: { ...automatic, deletion: true } },
    'manual deletion': { query: 'deletion&activation=manual', profile: { ...manual, deletion: true } },
    'disabled tab skipped': { query: 'disabled=skip', profile: { ...automatic, disabledTabs: 'skip' }, adapter: markSecond },
    'disabled tab focusable': { query: 'disabled=focusable', profile: { ...automatic, disabledTabs: 'focusable' }, adapter: markSecond },
    'manual with focusable disabled tab': { query: 'disabled=focusable&activation=manual', profile: { ...manual, disabledTabs: 'focusable' }, adapter: markSecond },
    'aria-controls only': { query: 'variant=controls-only' },
    'aria-labelledby only': { query: 'variant=labelledby-only' },
    'tabs slotted into a tab list in a shadow root': { query: 'variant=slotted' },
    'panel named by its own heading': { query: 'variant=panel-named-by-heading' },
    'association through ariaControlsElements': { query: 'variant=reflected-association' },
    'deletion next to a skipped disabled tab': { query: 'disabled=skip&deletion', profile: { ...automatic, disabledTabs: 'skip', deletion: true }, adapter: markSecond },
    'deletion next to a focusable disabled tab': { query: 'disabled=focusable&deletion', profile: { ...automatic, disabledTabs: 'focusable', deletion: true }, adapter: markSecond },
    'one panel shared by all tabs': {
      query: 'variant=shared-panel&deletion',
      profile: { ...automatic, deletion: true },
      adapter: (base) => ({ ...base, tabs: base.tabs.map((entry) => ({ ...entry, panel: base.page.getByRole('tabpanel') })) }),
    },
    'inactive panels collapsed to no height': { query: 'variant=collapsed-panels' },
    'unmounted inactive panels': { query: 'variant=unmounted-panels' },
    'panel with focusable content': {
      query: 'variant=focusable-content',
      adapter: (base) => ({ ...base, tabs: base.tabs.map((entry) => ({ ...entry, exit: entry.panel.getByRole('button') })) }),
    },
  };
  for (const [name, { query, profile = automatic, adapter = (base: TabsAdapter) => base }] of Object.entries(cases)) {
    test(name, async ({ page }) => {
      const reports = await evaluateAll(define(profile), adapter(tabs(page, query)));
      expectProblems(reports, []);
      expect(reports.some((report) => report.outcome === 'pass')).toBe(true);
    });
  }

  test('deleting the last tab does not apply when the last reachable tab is disabled', async ({ page }) => {
    const profile: TabsProfile = { ...automatic, disabledTabs: 'focusable', deletion: true };
    const reports = await evaluateAll(define(profile), markDisabled(tabs(page, 'disabled=focusable&disabledTab=Members&deletion'), 2));
    expectProblems(reports, []);
    expect(outcomeOf(reports, 'delete-next', 'tabs.delete-next')).toBe('pass');
    expect(outcomeOf(reports, 'delete-last', 'tabs.delete-last')).toBe('not-applicable');
  });

  test('undeclared optional behavior is not applicable', async ({ page }) => {
    const reports = await evaluateAll(define(automatic), tabs(page));
    for (const [scenario, rule] of [['home-end', 'tabs.home'], ['home-end', 'tabs.end'], ['delete-next', 'tabs.delete-next'], ['disabled', 'tabs.disabled'], ['activation', 'tabs.manual-hold']] as const) {
      expect(outcomeOf(reports, scenario, rule), rule).toBe('not-applicable');
    }
  });
});

test.describe('defects are detected by rule', () => {
  const cases: Record<string, Case & { expected: string[] }> = {
    'no-tablist-role': { expected: ['structure/tabs.roles fail', 'structure/tabs.containment fail'] },
    'tab-outside-list': { expected: ['structure/tabs.containment fail'] },
    'no-panel-role': { expected: ['structure/tabs.roles fail'] },
    'no-tablist-name': { expected: ['structure/tabs.tablist-name fail'] },
    'no-tab-name': { expected: ['structure/tabs.tab-name fail'] },
    'no-orientation': { query: 'orientation=vertical', profile: { ...automatic, orientation: 'vertical' }, expected: ['structure/tabs.orientation fail'] },
    'no-association': { expected: ['states/tabs.relationship fail'] },
    'crossed-controls': { expected: ['states/tabs.relationship fail'] },
    'stale-selected': { expected: ['states/tabs.selected-state fail', 'activation/tabs.auto-activation fail'] },
    'stale-panel': { expected: ['states/tabs.panel-visibility fail', 'activation/tabs.auto-activation fail'] },
    'all-panels-visible': { expected: ['states/tabs.panel-visibility fail'] },
    'enters-first-tab': { expected: ['enter-leave/tabs.enter fail'] },
    'all-tabs-tabbable': { expected: ['enter-leave/tabs.enter fail', 'enter-leave/tabs.leave fail'] },
    'arrow-next-dead': { expected: ['arrows/tabs.arrow-next fail', 'arrows/tabs.wrap fail', 'activation/tabs.auto-activation blocked'] },
    'previous-goes-first': { expected: ['arrows/tabs.arrow-previous fail', 'arrows/tabs.wrap fail'] },
    'no-wrap': { expected: ['arrows/tabs.wrap fail'] },
    'cross-axis': { expected: ['cross-axis/tabs.cross-axis fail'] },
    'rtl-ignored': {
      query: 'dir=rtl',
      profile: { ...automatic, direction: 'rtl' },
      expected: ['arrows/tabs.arrow-next fail', 'arrows/tabs.arrow-previous fail', 'arrows/tabs.wrap fail', 'activation/tabs.auto-activation blocked'],
    },
    'arrow-does-not-activate': { expected: ['activation/tabs.auto-activation fail'] },
    'arrow-activates': {
      query: 'activation=manual',
      profile: manual,
      expected: ['activation/tabs.manual-hold fail', 'activation/tabs.enter-activates blocked', 'activation/tabs.space-activates blocked'],
    },
    'enter-dead': { query: 'activation=manual', profile: manual, expected: ['activation/tabs.enter-activates fail'] },
    'space-dead': { query: 'activation=manual', profile: manual, expected: ['activation/tabs.space-activates fail'] },
    'home-dead': { query: 'homeEnd', profile: { ...automatic, homeEnd: true }, expected: ['home-end/tabs.home fail'] },
    'end-dead': { query: 'homeEnd', profile: { ...automatic, homeEnd: true }, expected: ['home-end/tabs.end fail'] },
    'disabled-not-skipped': {
      query: 'disabled=skip',
      profile: { ...automatic, disabledTabs: 'skip' },
      adapter: markSecond,
      expected: ['arrows/tabs.arrow-next fail', 'arrows/tabs.arrow-previous fail', 'disabled/tabs.disabled fail', 'activation/tabs.auto-activation blocked'],
    },
    'disabled-activates': { query: 'disabled=focusable', profile: { ...automatic, disabledTabs: 'focusable' }, adapter: markSecond, expected: ['disabled/tabs.disabled fail'] },
    'delete-dead': { query: 'deletion', profile: { ...automatic, deletion: true }, expected: ['delete-next/tabs.delete-next fail', 'delete-last/tabs.delete-last fail'] },
    'delete-loses-focus': { query: 'deletion', profile: { ...automatic, deletion: true }, expected: ['delete-next/tabs.delete-next fail', 'delete-last/tabs.delete-last fail'] },
  };
  for (const [defect, { query = '', profile = automatic, adapter = (base: TabsAdapter) => base, expected }] of Object.entries(cases)) {
    test(defect, async ({ page }) => {
      expectProblems(await evaluateAll(define(profile), adapter(tabs(page, `${query}&defect=${defect}`))), expected);
    });
  }

  test('right-to-left arrow findings are attributed to library policy, not to the APG', async ({ page }) => {
    const categories = async (profile: TabsProfile, query: string) => {
      const arrows = define(profile).scenarios.find((scenario) => scenario.id === 'arrows');
      const report = await arrows?.evaluate(tabs(page, query));
      return report?.findings.map((finding) => finding.source.category);
    };
    expect(await categories({ ...automatic, direction: 'rtl' }, 'dir=rtl&defect=rtl-ignored')).toEqual(['library-policy', 'library-policy', 'library-policy']);
    expect(await categories(automatic, 'defect=no-wrap')).toEqual(['apg-guidance', 'apg-guidance', 'apg-guidance']);
  });

  test('the wrong activation profile is reported', async ({ page }) => {
    const reports = await evaluateAll(define(manual), tabs(page));
    expectProblems(reports, ['activation/tabs.manual-hold fail', 'activation/tabs.enter-activates blocked', 'activation/tabs.space-activates blocked']);
  });
});

test.describe('problems outside the component are not component failures', () => {
  const structure = async (profile: TabsProfile, adapter: TabsAdapter) => {
    const scenarios = define(profile).scenarios.filter((scenario) => scenario.id === 'structure');
    return Promise.all(scenarios.map((scenario) => scenario.evaluate(adapter)));
  };
  test('a disabled tab without a policy is a configuration error', async ({ page }) => {
    const [report] = await structure(automatic, markDisabled(tabs(page, 'disabled=skip')));
    expect(report?.findings[0]).toMatchObject({ outcome: 'error', phase: 'configuration' });
  });
  test('a page direction that contradicts the profile is an error', async ({ page }) => {
    const [report] = await structure({ ...automatic, direction: 'rtl' }, tabs(page));
    expect(report?.findings[0]).toMatchObject({ outcome: 'error', phase: 'setup' });
  });
  test('aria-activedescendant is unsupported', async ({ page }) => {
    const base = tabs(page);
    const [report] = await structure(automatic, {
      ...base,
      prepare: async () => {
        await base.prepare();
        await base.tablist.evaluate((element) => element.setAttribute('aria-activedescendant', 'tab-overview'));
      },
    });
    expect(report?.outcome).toBe('unsupported');
  });
  test('a multi-selectable tab list is unsupported', async ({ page }) => {
    const base = tabs(page);
    const [report] = await structure(automatic, {
      ...base,
      prepare: async () => {
        await base.prepare();
        await base.tablist.evaluate((element) => element.setAttribute('aria-multiselectable', 'true'));
      },
    });
    expect(report?.outcome).toBe('unsupported');
  });
});
