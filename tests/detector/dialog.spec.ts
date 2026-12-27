import { expect, test } from '@playwright/test';
import { defineDialogContract } from '../../src/index.js';
import type { DialogAdapter, DialogProfile } from '../../src/index.js';
import { customDialog, nativeDialog } from '../support/adapters.js';
import { evaluateAll, expectProblems, outcomeOf } from '../support/findings.js';

const custom: DialogProfile = { implementation: 'custom' };
const define = (profile: DialogProfile = custom, timeout = 600) => defineDialogContract({ component: 'fixture', profile, timeout });

test('conforming custom dialog passes every rule', async ({ page }) => {
  const reports = await evaluateAll(define(), customDialog(page));
  expectProblems(reports, []);
  expect(reports.flatMap((report) => report.findings).every((finding) => finding.outcome === 'pass')).toBe(true);
});

test('conforming native dialog passes every rule', async ({ page }) => {
  const reports = await evaluateAll(define({ implementation: 'native' }), nativeDialog(page));
  expectProblems(reports, []);
  expect(reports.flatMap((report) => report.findings).every((finding) => finding.outcome === 'pass')).toBe(true);
});

test.describe('valid variations are not reported', () => {
  const variations: Record<string, { profile?: DialogProfile; adapter?: (base: DialogAdapter) => Partial<DialogAdapter>; timeout?: number }> = {
    'static-initial-focus': { adapter: ({ page }) => ({ initialFocus: page.locator('#profile-title') }) },
    'container-initial-focus': {},
    'successor-return': { adapter: ({ page }) => ({ returnFocus: page.locator('#next-step') }) },
    described: {},
    delayed: { timeout: 2000 },
    shadow: {},
    'legacy-aria-hidden': {},
    'inert-background': { profile: { implementation: 'custom', tabBoundary: 'may-exit-to-browser' } },
  };
  for (const [variant, { profile, adapter, timeout }] of Object.entries(variations)) {
    test(variant, async ({ page }) => {
      const base = customDialog(page, `variant=${variant}`);
      expectProblems(await evaluateAll(define(profile, timeout), { ...base, ...adapter?.(base) }), []);
    });
  }
});

const NESTED_BLOCKED = ['dismiss-topmost', 'return-focus', 'parent-recovery'].map((rule) => `nested/dialog.nested.${rule} blocked`);
const NESTED_NOT_CONTAINED = ['nested/dialog.nested.active-layer fail', ...NESTED_BLOCKED];
const FOCUS_NOT_INSIDE = ['initial-focus/dialog.initial-focus fail', 'escape/dialog.escape blocked', 'escape/dialog.return-focus blocked', ...NESTED_NOT_CONTAINED];

test.describe('defects are detected by rule', () => {
  const defects: Record<string, string[]> = {
    'no-initial-focus': FOCUS_NOT_INSIDE,
    'focus-stolen': FOCUS_NOT_INSIDE,
    'no-role': ['opening/dialog.role fail'],
    'no-name': ['opening/dialog.name fail'],
    'not-modal': ['opening/dialog.modal fail'],
    'click-through': ['opening/dialog.background-blocked fail'],
    'no-forward-trap': ['tab-forward/dialog.tab-forward fail', 'tab-forward/dialog.tab-sequence blocked', ...NESTED_NOT_CONTAINED],
    'no-backward-trap': ['tab-backward/dialog.tab-backward fail', 'tab-backward/dialog.tab-sequence blocked', ...NESTED_NOT_CONTAINED],
    'wrong-order': ['tab-forward/dialog.tab-sequence fail', 'tab-backward/dialog.tab-sequence fail'],
    'stuck-at-end': ['tab-forward/dialog.tab-sequence fail'],
    'no-escape': [
      'escape/dialog.escape fail',
      'escape/dialog.return-focus blocked',
      'nested/dialog.nested.dismiss-topmost fail',
      'nested/dialog.nested.return-focus blocked',
      'nested/dialog.nested.parent-recovery blocked',
    ],
    'close-does-nothing': ['close-control/dialog.close-control fail', 'close-control/dialog.return-focus blocked'],
    'no-return-focus': ['escape/dialog.return-focus fail', 'close-control/dialog.return-focus fail'],
    'escape-closes-all': [
      'nested/dialog.nested.dismiss-topmost fail',
      'nested/dialog.nested.return-focus blocked',
      'nested/dialog.nested.parent-recovery blocked',
    ],
    'nested-wrong-return': ['nested/dialog.nested.return-focus fail'],
    'nested-breaks-parent-trap': ['nested/dialog.nested.parent-recovery fail'],
    'nested-not-contained': NESTED_NOT_CONTAINED,
    'stays-hidden': [
      'opening/dialog.open fail',
      ...['role', 'name', 'modal', 'background-blocked'].map((rule) => `opening/dialog.${rule} blocked`),
      'initial-focus/dialog.initial-focus blocked',
      'tab-forward/dialog.tab-forward blocked',
      'tab-forward/dialog.tab-sequence blocked',
      'tab-backward/dialog.tab-backward blocked',
      'tab-backward/dialog.tab-sequence blocked',
      'escape/dialog.escape blocked',
      'escape/dialog.return-focus blocked',
      'close-control/dialog.close-control blocked',
      'close-control/dialog.return-focus blocked',
      'nested/dialog.nested.active-layer blocked',
      ...NESTED_BLOCKED,
    ],
  };
  for (const [defect, expected] of Object.entries(defects)) {
    test(defect, async ({ page }) => {
      expectProblems(await evaluateAll(define(), customDialog(page, `defect=${defect}`)), expected);
    });
  }

  test('a wrong initial target is reported even though focus is inside', async ({ page }) => {
    const reports = await evaluateAll(define(), customDialog(page, '', { initialFocus: page.locator('#profile-close') }));
    expectProblems(reports, ['initial-focus/dialog.initial-focus fail']);
  });

  test('aria-hidden background is not assumed when nothing could be inspected', async ({ page }) => {
    const adapter = customDialog(page, 'variant=legacy-aria-hidden', { trigger: page.getByRole('button', { name: 'Edit profile' }) });
    delete adapter.background;
    const opening = define().scenarios.filter((scenario) => scenario.id === 'opening');
    expectProblems(await Promise.all(opening.map((scenario) => scenario.evaluate(adapter))), ['opening/dialog.modal fail']);
  });

  test('a native dialog opened with show() is not modal', async ({ page }) => {
    const { scenarios } = define({ implementation: 'native' });
    const opening = scenarios.find((scenario) => scenario.id === 'opening');
    const report = await opening?.evaluate(nativeDialog(page, 'mode=non-modal'));
    expectProblems(report ? [report] : [], ['opening/dialog.modal fail', 'opening/dialog.background-blocked fail']);
  });
});

test.describe('optional capabilities', () => {
  test('undeclared capabilities are not applicable, with a reason', async ({ page }) => {
    const adapter = customDialog(page);
    delete adapter.nested;
    delete adapter.closeControl;
    delete adapter.background;
    const reports = await evaluateAll(define(), adapter);
    expectProblems(reports, []);
    expect(outcomeOf(reports, 'close-control', 'dialog.close-control')).toBe('not-applicable');
    expect(outcomeOf(reports, 'nested', 'dialog.nested.active-layer')).toBe('not-applicable');
    expect(outcomeOf(reports, 'opening', 'dialog.background-blocked')).toBe('not-applicable');
    const reasons = reports.flatMap((report) => report.findings).filter((finding) => finding.outcome === 'not-applicable');
    expect(reasons.every((finding) => finding.applicability.reason !== '')).toBe(true);
  });

  test('an excluded rule stays in the report and nested dismissal uses the close control', async ({ page }) => {
    const contract = defineDialogContract({
      component: 'fixture',
      profile: custom,
      timeout: 600,
      exclude: [{ rule: 'dialog.escape', reason: 'Escape is blocked while saving' }],
    });
    const base = customDialog(page, 'defect=no-escape');
    const reports = await evaluateAll(contract, { ...base, ...(base.nested && { nested: { ...base.nested, closeControl: page.locator('#confirm-close') } }) });
    expectProblems(reports, []);
    const escape = reports.find((report) => report.scenarioId === 'escape');
    expect(escape?.outcome).toBe('not-applicable');
    expect(escape?.findings[0]?.applicability).toEqual({ status: 'excluded', reason: 'Escape is blocked while saving' });
    expect(outcomeOf(reports, 'nested', 'dialog.nested.dismiss-topmost')).toBe('pass');
  });
});

test.describe('problems outside the component are not component failures', () => {
  const opening = () => define().scenarios.filter((scenario) => scenario.id === 'opening');
  const evaluateOpening = async (adapter: DialogAdapter) => Promise.all(opening().map((scenario) => scenario.evaluate(adapter)));
  const FIRST_ERROR = ['opening/dialog.open error', ...['role', 'name', 'modal', 'background-blocked'].map((rule) => `opening/dialog.${rule} blocked`)];

  test('prepare() throwing is a setup error', async ({ page }) => {
    const reports = await evaluateOpening(customDialog(page, '', { prepare: () => Promise.reject(new Error('mount exploded')) }));
    expectProblems(reports, FIRST_ERROR);
    expect(reports[0]?.findings[0]).toMatchObject({ phase: 'setup' });
    expect(reports[0]?.findings[0]?.observed).toContain('mount exploded');
  });
  test('an ambiguous locator is an error', async ({ page }) => {
    const reports = await evaluateOpening(customDialog(page, '', { trigger: page.locator('button') }));
    expectProblems(reports, FIRST_ERROR);
    expect(reports[0]?.findings[0]?.observed).toMatch(/matches 2 elements/);
  });
  test('a dialog locator that never matches is an error, because the cause is unknown', async ({ page }) => {
    const reports = await evaluateOpening(customDialog(page, '', { dialog: page.locator('#typo') }));
    expectProblems(reports, FIRST_ERROR);
    expect(reports[0]?.findings[0]?.observed).toMatch(/no element/);
  });
  test('a dialog that is already open is a setup error', async ({ page }) => {
    const prepare = async () => {
      await page.goto('/fixtures/dialog.html');
      await page.locator('#open').click();
    };
    expectProblems(await evaluateOpening(customDialog(page, '', { prepare })), FIRST_ERROR);
  });
  test('empty tabStops is a configuration error', async ({ page }) => {
    const reports = await evaluateOpening(customDialog(page, '', { tabStops: [] }));
    expectProblems(reports, FIRST_ERROR);
    expect(reports[0]?.findings[0]).toMatchObject({ phase: 'configuration' });
  });
  test('a component inside a frame is unsupported', async ({ page, baseURL }) => {
    const frame = page.frameLocator('iframe');
    const reports = await evaluateOpening(
      customDialog(page, '', {
        prepare: async () => {
          await page.goto('/fixtures/tabs.html');
          await page.setContent(`<iframe width="900" height="600" src="${baseURL}/fixtures/dialog.html"></iframe>`);
        },
        trigger: frame.locator('#open'),
        dialog: frame.locator('#profile'),
      }),
    );
    expect(reports[0]?.outcome).toBe('unsupported');
  });
  test('a frame among the tab stops is unsupported, not a containment failure', async ({ page }) => {
    const adapter = customDialog(page, '', {
      prepare: async () => {
        await page.goto('/fixtures/dialog.html');
        await page.evaluate(() => {
          document.getElementById('open')?.addEventListener('click', () => {
            const frame = document.createElement('iframe');
            frame.srcdoc = '<button>inside</button>';
            document.querySelector('#profile-nested')?.before(frame);
          });
        });
      },
    });
    const forward = define().scenarios.filter((scenario) => scenario.id === 'tab-forward');
    const reports = await Promise.all(forward.map((scenario) => scenario.evaluate(adapter)));
    expect(outcomeOf(reports, 'tab-forward', 'dialog.tab-forward')).toBe('unsupported');
  });
});

test('identical runs produce identical stable data', async ({ page }) => {
  const strip = (reports: Awaited<ReturnType<typeof evaluateAll>>) => reports.map((report) => ({ ...report, volatile: undefined }));
  const adapter = customDialog(page, 'defect=no-forward-trap');
  expect(strip(await evaluateAll(define(), adapter))).toEqual(strip(await evaluateAll(define(), adapter)));
});
