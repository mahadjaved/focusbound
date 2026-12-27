import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { TestInfo } from '@playwright/test';
import type { AggregateReport } from '../../src/index.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

interface Run {
  code: number | null;
  output: string;
  report: AggregateReport;
  markdown: string;
  stats: { expected: number; skipped: number; unexpected: number; flaky: number };
}

async function runCli(testInfo: TestInfo, args: string[], env: Record<string, string> = {}): Promise<Run> {
  const directory = testInfo.outputPath('cli');
  const child = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '-c', 'tests/cli/project/playwright.config.ts', ...args], {
    cwd: root,
    env: { ...process.env, ...env, CLI_OUTPUT: directory },
  });
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  const code = await new Promise<number | null>((resolve) => child.on('close', resolve));
  const read = (path: string) => readFile(`${directory}/${path}`, 'utf8');
  return {
    code,
    output,
    report: JSON.parse(await read('a11y/report.json')) as AggregateReport,
    markdown: await read('a11y/report.md'),
    stats: (JSON.parse(await read('playwright.json')) as { stats: Run['stats'] }).stats,
  };
}

test('a conforming component passes, skips what does not apply and writes reports', async ({}, testInfo) => {
  const { code, output, report, markdown, stats } = await runCli(testInfo, ['passing']);
  expect(code, output).toBe(0);
  expect(report.verdict).toBe('verified');
  expect(stats).toMatchObject({ expected: 6, skipped: 4, unexpected: 0 });
  expect(report.scenarios).toHaveLength(10);
  expect(markdown).toContain('Verdict: **verified**');
  expect(output).toContain('verified');
});

test('a defect fails the run and points at the calling test', async ({}, testInfo) => {
  const { code, output, report } = await runCli(testInfo, ['failing']);
  expect(code).toBe(1);
  expect(report.verdict).toBe('failed');
  expect(output).toContain('dialog.escape');
  expect(output).toMatch(/at .*failing\.spec\.ts:10/);
  expect(output).not.toMatch(/at .*dist\/engine\.js/);
  expect(report.scenarios[0]?.volatile.artifacts).toEqual(['a11y-behavior:cli-dialog/escape.png']);
});

test('a retry reports the last attempt and says that it was retried', async ({}, testInfo) => {
  const { output, report, stats } = await runCli(testInfo, ['failing', '--retries=1']);
  expect(stats.flaky).toBe(1);
  expect(report.scenarios.map((scenario) => [scenario.outcome, scenario.volatile.retry])).toEqual([['pass', 1]]);
  expect(output).toContain('1 scenario passed only after a retry');
});

test('running part of a contract is reported as incomplete', async ({}, testInfo) => {
  const { code, output, report } = await runCli(testInfo, ['passing', '--grep', 'arrow keys']);
  expect(code, output).toBe(0);
  expect(report.verdict).toBe('incomplete');
  expect(report.missingScenarios).toHaveLength(9);
  expect(output).toContain('incomplete');
});

test('a run without any accessibility check fails unless allowed', async ({}, testInfo) => {
  const rejected = await runCli(testInfo, ['unrelated']);
  expect(rejected.code).toBe(1);
  expect(rejected.report.verdict).toBe('not-verified');
  const allowed = await runCli(testInfo, ['unrelated'], { CLI_ALLOW_EMPTY: '1' });
  expect(allowed.code, allowed.output).toBe(0);
});
