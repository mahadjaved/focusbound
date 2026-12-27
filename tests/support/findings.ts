import { expect } from '@playwright/test';
import type { Contract, ScenarioReport } from '../../src/index.js';

/** Runs every scenario of a contract, each from a fresh prepare(). */
export async function evaluateAll<Adapter>(contract: Contract<Adapter>, adapter: Adapter): Promise<ScenarioReport[]> {
  const reports: ScenarioReport[] = [];
  for (const scenario of contract.scenarios) reports.push(await scenario.evaluate(adapter));
  return reports;
}

/**
 * Asserts the complete set of problems, so both a missed defect and an unexpected extra finding fail the test.
 * Entries read "scenario/rule outcome".
 */
export function expectProblems(reports: ScenarioReport[], expected: string[]): void {
  const problems = reports.flatMap((report) =>
    report.findings
      .filter((finding) => finding.outcome !== 'pass' && finding.outcome !== 'not-applicable')
      .map((finding) => `${report.scenarioId}/${finding.ruleId} ${finding.outcome}`),
  );
  const detail = JSON.stringify(reports.flatMap((report) => report.findings.filter((finding) => !['pass', 'not-applicable'].includes(finding.outcome)).map(({ ruleId, observed }) => ({ ruleId, observed }))), null, 1);
  expect(problems.sort(), detail).toEqual([...expected].sort());
}

export function outcomeOf(reports: ScenarioReport[], scenarioId: string, ruleId: string): string | undefined {
  return reports.find((report) => report.scenarioId === scenarioId)?.findings.find((finding) => finding.ruleId === ruleId)?.outcome;
}
