import { expect, test } from '@playwright/test';
import { aggregateReports, renderMarkdown, scenarioOutcome } from '../../src/report.js';
import type { RuleId } from '../../src/rules.js';
import type { Finding, Outcome, ScenarioReport } from '../../src/types.js';

function finding(outcome: Outcome, ruleId: RuleId = 'dialog.open'): Finding {
  return {
    ruleId,
    scenarioId: 'opening',
    outcome,
    applicability: { status: outcome === 'not-applicable' ? 'profile' : 'applicable', reason: 'because' },
    source: { category: 'apg-guidance', title: 'APG', url: 'https://example.test/', section: 'Keyboard' },
    expected: 'expected',
    observed: 'observed',
  };
}

function report(outcomes: Outcome[], overrides: Partial<ScenarioReport> = {}): ScenarioReport {
  const findings = outcomes.map((outcome) => finding(outcome));
  return {
    schemaVersion: '1.0',
    packageVersion: '0.0.0',
    contract: 'dialog',
    component: 'demo',
    scenarioId: 'opening',
    title: 'opening',
    profile: {},
    plannedScenarios: ['opening'],
    environment: { project: 'chromium', browser: 'chromium', browserVersion: '1' },
    outcome: scenarioOutcome(findings),
    steps: [],
    findings,
    volatile: { startedAt: 'now', durationMs: 1, retry: 0, artifacts: [] },
    ...overrides,
  };
}

test.describe('scenario outcome', () => {
  const cases: [Outcome[], Outcome][] = [
    [['pass', 'pass'], 'pass'],
    [['pass', 'not-applicable'], 'pass'],
    [['not-applicable'], 'not-applicable'],
    [['pass', 'blocked'], 'blocked'],
    [['blocked', 'unsupported'], 'unsupported'],
    [['unsupported', 'fail', 'blocked'], 'fail'],
    [['fail', 'error'], 'error'],
    [[], 'error'],
  ];
  for (const [input, expected] of cases) {
    test(`${input.join('+') || 'no findings'} is ${expected}`, () => {
      expect(scenarioOutcome(input.map((outcome) => finding(outcome)))).toBe(expected);
    });
  }
});

test.describe('aggregate verdict', () => {
  test('no reports is not-verified', () => {
    expect(aggregateReports([]).verdict).toBe('not-verified');
  });
  test('only inapplicable findings is not-verified', () => {
    expect(aggregateReports([report(['not-applicable'])]).verdict).toBe('not-verified');
  });
  test('passing complete coverage is verified', () => {
    expect(aggregateReports([report(['pass'])]).verdict).toBe('verified');
  });
  for (const outcome of ['fail', 'error', 'blocked', 'unsupported'] as const) {
    test(`${outcome} next to a pass is failed`, () => {
      expect(aggregateReports([report(['pass']), report([outcome], { component: 'other' })]).verdict).toBe('failed');
    });
  }
  test('a planned scenario with no report is incomplete and named', () => {
    const result = aggregateReports([report(['pass'], { plannedScenarios: ['opening', 'escape'] })]);
    expect(result.verdict).toBe('incomplete');
    expect(result.missingScenarios).toEqual([{ project: 'chromium', component: 'demo', contract: 'dialog', scenarioId: 'escape' }]);
  });
  test('missing scenarios are tracked per project', () => {
    const firefox = { project: 'firefox', browser: 'firefox', browserVersion: '1' };
    const plannedScenarios = ['opening', 'escape'];
    const result = aggregateReports([
      report(['pass'], { plannedScenarios }),
      report(['pass'], { plannedScenarios, scenarioId: 'escape' }),
      report(['pass'], { plannedScenarios, environment: firefox }),
    ]);
    expect(result.missingScenarios.map((entry) => entry.project)).toEqual(['firefox']);
  });
  test('exclusions stay visible in a verified result', () => {
    const excluded = finding('not-applicable', 'dialog.escape');
    excluded.applicability = { status: 'excluded', reason: 'policy 7' };
    const result = aggregateReports([report(['pass'], { findings: [finding('pass'), excluded] })]);
    expect(result.verdict).toBe('verified');
    expect(result.exclusions).toEqual([{ component: 'demo', ruleId: 'dialog.escape', reason: 'policy 7' }]);
    expect(renderMarkdown(result)).toContain('policy 7');
  });
  test('order of input does not change the output', () => {
    const a = report(['pass'], { component: 'a' });
    const b = report(['fail'], { component: 'b' });
    expect(JSON.stringify(aggregateReports([a, b]))).toBe(JSON.stringify(aggregateReports([b, a])));
  });
});

test('markdown escapes user-controlled values', () => {
  const hostile = report(['fail'], { component: '<img src=x>|`a`\n# heading' });
  const text = renderMarkdown(aggregateReports([hostile]));
  expect(text).not.toContain('<img');
  expect(text).not.toMatch(/^# heading/m);
  expect(text).toContain('\\|');
});
