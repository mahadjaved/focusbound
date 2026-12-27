import type { ContractKind, Finding, Outcome, ScenarioReport } from './types.js';

const SEVERITY: readonly Outcome[] = ['error', 'fail', 'unsupported', 'blocked', 'pass', 'not-applicable'];

/** The most severe finding decides. A scenario without findings is an error, never a pass. */
export function scenarioOutcome(findings: readonly Finding[]): Outcome {
  return SEVERITY.find((outcome) => findings.some((finding) => finding.outcome === outcome)) ?? 'error';
}

/**
 * - `verified`: at least one rule passed, nothing went wrong and every planned scenario reported.
 * - `incomplete`: as above, but some planned scenarios never reported.
 * - `not-verified`: no applicable rule was evaluated.
 * - `failed`: at least one fail, error, unsupported or blocked finding.
 */
export type Verdict = 'verified' | 'incomplete' | 'not-verified' | 'failed';

export interface AggregateReport {
  schemaVersion: '1.0';
  verdict: Verdict;
  counts: Record<Outcome, number>;
  missingScenarios: { project: string; component: string; contract: ContractKind; scenarioId: string }[];
  exclusions: { component: string; ruleId: string; reason: string }[];
  scenarios: ScenarioReport[];
}

const groupKey = (report: ScenarioReport) => JSON.stringify([report.environment.project, report.component, report.contract]);
const sortKey = (report: ScenarioReport) => `${groupKey(report)}${report.scenarioId}`;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function aggregateReports(reports: readonly ScenarioReport[]): AggregateReport {
  const scenarios = [...reports].sort((a, b) => compare(sortKey(a), sortKey(b)));
  const counts: Record<Outcome, number> = { pass: 0, fail: 0, 'not-applicable': 0, unsupported: 0, blocked: 0, error: 0 };
  const exclusions = new Map<string, AggregateReport['exclusions'][number]>();
  const groups = new Map<string, ScenarioReport[]>();

  for (const report of scenarios) {
    groups.set(groupKey(report), [...(groups.get(groupKey(report)) ?? []), report]);
    for (const { outcome, applicability, ruleId } of report.findings) {
      counts[outcome] += 1;
      if (applicability.status !== 'excluded') continue;
      const exclusion = { component: report.component, ruleId, reason: applicability.reason };
      exclusions.set(JSON.stringify(exclusion), exclusion);
    }
  }

  const missingScenarios = [...groups.values()].flatMap((group) => {
    const { environment, component, contract, plannedScenarios } = group[0] as ScenarioReport;
    const seen = new Set(group.map((report) => report.scenarioId));
    return plannedScenarios.filter((id) => !seen.has(id)).map((scenarioId) => ({ project: environment.project, component, contract, scenarioId }));
  });

  let verdict: Verdict = 'verified';
  if (scenarios.some((report) => !['pass', 'not-applicable'].includes(report.outcome))) verdict = 'failed';
  else if (counts.pass === 0) verdict = 'not-verified';
  else if (missingScenarios.length) verdict = 'incomplete';

  return { schemaVersion: '1.0', verdict, counts, missingScenarios, exclusions: [...exclusions.values()], scenarios };
}

/** Makes a value safe inside a Markdown table cell or list item. */
function cell(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]|]/g, '\\$&');
}

export function renderMarkdown(report: AggregateReport): string {
  const lines = [
    '# Accessibility behavior report',
    '',
    `Verdict: **${report.verdict}**`,
    '',
    'This covers only the behaviors listed in the JSON report, in the browsers listed there. It is not a WCAG conformance result.',
    '',
    '| Outcome | Findings |',
    '| --- | --- |',
    ...Object.entries(report.counts).map(([outcome, count]) => `| ${outcome} | ${count} |`),
  ];
  const problems = report.scenarios.flatMap((scenario) =>
    scenario.findings
      .filter((finding) => finding.outcome !== 'pass' && finding.outcome !== 'not-applicable')
      .map((finding) => ({ scenario, finding })),
  );
  if (problems.length) {
    lines.push('', '## Problems', '', '| Project | Component | Scenario | Rule | Outcome | Expected | Observed |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const { scenario, finding } of problems) {
      const values = [scenario.environment.project, scenario.component, scenario.scenarioId, finding.ruleId, finding.outcome, finding.expected, finding.observed];
      lines.push(`| ${values.map(cell).join(' | ')} |`);
    }
  }
  if (report.exclusions.length) {
    lines.push('', '## Excluded rules', '');
    for (const item of report.exclusions) lines.push(`- ${cell(item.component)}: ${cell(item.ruleId)}. Reason: ${cell(item.reason)}`);
  }
  if (report.missingScenarios.length) {
    lines.push('', '## Planned scenarios without a report', '');
    for (const item of report.missingScenarios) lines.push(`- ${cell(item.project)}: ${cell(item.component)}, ${item.contract}/${item.scenarioId}`);
  }
  return `${lines.join('\n')}\n`;
}
