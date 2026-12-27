import { expect, test } from '@playwright/test';
import { defineDialogContract, defineTabsContract, rules } from '../../src/index.js';

test('exclusions need a reason', () => {
  expect(() => defineDialogContract({ component: 'x', profile: { implementation: 'custom' }, exclude: [{ rule: 'dialog.escape', reason: '  ' }] })).toThrow(/reason/);
});
test('exclusions must name a rule of the contract', () => {
  const exclude = [{ rule: 'tabs.wrap' as const, reason: 'r' }];
  expect(() => defineDialogContract({ component: 'x', profile: { implementation: 'custom' }, exclude })).toThrow(/tabs\.wrap/);
});
test('a component identifier is required', () => {
  expect(() => defineDialogContract({ component: '', profile: { implementation: 'custom' } })).toThrow(/component/);
});
test('excluding every rule is rejected', () => {
  const exclude = rules.filter((rule) => rule.contract === 'tabs').map((rule) => ({ rule: rule.id, reason: 'r' }));
  expect(() => defineTabsContract({ component: 'x', profile: { activation: 'manual' }, exclude })).toThrow(/every rule/);
});
test('direction is rejected for vertical tabs', () => {
  expect(() => defineTabsContract({ component: 'x', profile: { activation: 'manual', orientation: 'vertical', direction: 'rtl' } })).toThrow(/direction/);
});
test('scenario titles are unique and name the component', () => {
  const { scenarios } = defineTabsContract({ component: 'account', profile: { activation: 'manual' } });
  expect(new Set(scenarios.map((scenario) => scenario.title)).size).toBe(scenarios.length);
  expect(scenarios.every((scenario) => scenario.title.startsWith('account: '))).toBe(true);
});
test('normative rules name the specification and the requirement level', () => {
  const normative = rules.filter((rule) => rule.source.category === 'normative');
  expect(normative.map((rule) => rule.id)).toEqual(['dialog.name', 'tabs.containment', 'tabs.relationship', 'tabs.selected-state', 'tabs.panel-visibility']);
  for (const { id, source } of normative) {
    expect(source.title, id).toBe('WAI-ARIA 1.2');
    expect(source.section, id).toMatch(/authors (MUST|SHOULD) /);
  }
});
test('every catalog rule has a scenario, a source and an expectation', () => {
  const used = new Set([
    ...defineDialogContract({ component: 'd', profile: { implementation: 'custom' } }).scenarios.flatMap((scenario) => scenario.rules),
    ...defineTabsContract({ component: 't', profile: { activation: 'manual' } }).scenarios.flatMap((scenario) => scenario.rules),
  ]);
  expect([...used].sort()).toEqual(rules.map((rule) => rule.id).sort());
  for (const rule of rules) {
    expect(rule.source.url).toMatch(/^https:\/\//);
    expect(rule.expected).not.toBe('');
  }
});
