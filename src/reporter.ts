import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { FullConfig, FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { ATTACHMENT_PREFIX } from './engine.js';
import { aggregateReports, renderMarkdown } from './report.js';
import type { AggregateReport } from './report.js';
import type { ScenarioReport } from './types.js';

export interface A11yBehaviorReporterOptions {
  /** Where report.json and report.md go, relative to the Playwright config. Default `a11y-behavior-report`. */
  outputDir?: string;
  /** Accept a run in which no applicable rule was evaluated. Default false: such a run fails. */
  allowEmpty?: boolean;
  /** Fail when some planned scenarios never reported, for example because of `--grep`. Default false: they are listed. */
  requireComplete?: boolean;
}

/** Collects the scenario reports of a run into one JSON and one Markdown file. Writes locally and sends nothing. */
export default class A11yBehaviorReporter implements Reporter {
  private readonly attempts = new Map<string, ScenarioReport[]>();
  private outputDir = '';

  constructor(private readonly options: A11yBehaviorReporterOptions = {}) {}

  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig): void {
    this.outputDir = resolve(config.configFile ? join(config.configFile, '..') : config.rootDir, this.options.outputDir ?? 'a11y-behavior-report');
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const reports = result.attachments
      .filter((attachment) => attachment.name.startsWith(ATTACHMENT_PREFIX) && attachment.contentType === 'application/json' && attachment.body)
      .map((attachment) => JSON.parse(String(attachment.body)) as ScenarioReport);
    // Attempts arrive in order, so the last one wins, even when it reported nothing.
    if (reports.length || this.attempts.has(test.id)) this.attempts.set(test.id, reports);
  }

  async onEnd(result: FullResult): Promise<{ status?: FullResult['status'] } | undefined> {
    const report = aggregateReports([...this.attempts.values()].flat());
    await mkdir(this.outputDir, { recursive: true });
    await writeFile(join(this.outputDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    await writeFile(join(this.outputDir, 'report.md'), renderMarkdown(report));
    console.log(this.summary(report));

    const { verdict } = report;
    const rejected = verdict === 'failed' || (verdict === 'not-verified' && !this.options.allowEmpty) || (verdict === 'incomplete' && this.options.requireComplete);
    return rejected && result.status === 'passed' ? { status: 'failed' } : undefined;
  }

  private summary({ verdict, counts, missingScenarios, exclusions, scenarios }: AggregateReport): string {
    const findings = Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([outcome, count]) => `${count} ${outcome}`);
    const lines = [`\na11y-behavior: ${verdict} (${findings.join(', ') || 'no accessibility behavior check ran'})`];
    const retried = scenarios.filter((scenario) => scenario.outcome === 'pass' && scenario.volatile.retry > 0).length;
    if (retried) lines.push(`  ${retried} ${retried === 1 ? 'scenario' : 'scenarios'} passed only after a retry`);
    if (exclusions.length) lines.push(`  ${exclusions.length} excluded: ${exclusions.map((item) => `${item.component} ${item.ruleId}`).join(', ')}`);
    if (missingScenarios.length) lines.push(`  ${missingScenarios.length} planned scenarios did not report; see report.md`);
    lines.push(`  ${join(this.outputDir, 'report.json')}`);
    return lines.join('\n');
  }
}
