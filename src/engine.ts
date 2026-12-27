import { readFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { test } from '@playwright/test';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { AdapterError, BehaviorContractError, Halt, UnsupportedError } from './errors.js';
import { eventually, focusRelativeTo, settle } from './observe.js';
import type { Observation } from './observe.js';
import { scenarioOutcome } from './report.js';
import { getRule, rules } from './rules.js';
import type { RuleId } from './rules.js';
import type { Applicability, Contract, ContractKind, ContractOptions, Finding, Outcome, Phase, RuleSource, Scenario, ScenarioReport, Step } from './types.js';

export const ATTACHMENT_PREFIX = 'a11y-behavior:';

const { version: packageVersion } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

export interface BaseAdapter {
  page: Page;
  prepare: () => Promise<void>;
}

export interface ScenarioSpec<Adapter> {
  id: string;
  title: string;
  rules: readonly RuleId[];
  /** The rule whose interaction the scenario exists for. When it does not apply, nothing in the scenario does. */
  primary?: RuleId;
  /** Why a rule does not apply to this adapter and profile, or undefined when it does. */
  notApplicable?: (rule: RuleId, adapter: Adapter) => string | undefined;
  /** Replaces the catalog source of every rule in the scenario when the profile changes where the expectation comes from. */
  source?: RuleSource;
  run: (context: ScenarioContext, adapter: Adapter) => Promise<void>;
}

interface Result {
  outcome: Outcome;
  observed: string;
  phase?: Phase;
}

/** Playwright appends a multi-line, colored call log. The first line carries the cause; the trace has the rest. */
function message(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return error instanceof Halt || error instanceof AdapterError ? text : (stripVTControlCharacters(text).split('\n')[0] ?? '');
}

/** Records what one scenario did and saw. */
export class ScenarioContext {
  readonly steps: Step[] = [];
  readonly results = new Map<RuleId, Result>();

  constructor(
    readonly page: Page,
    readonly timeout: number,
    private readonly applicable: ReadonlySet<RuleId>,
    /** Rules excluded for the whole contract, including ones this scenario does not own. */
    readonly excluded: ReadonlySet<RuleId>,
  ) {}

  applies(rule: RuleId): boolean {
    return this.applicable.has(rule);
  }

  private async step(kind: Step['kind'], description: string, action: () => Promise<unknown>): Promise<void> {
    this.steps.push({ kind, description });
    try {
      await test.step(`${kind}: ${description}`, action);
    } catch (error) {
      if (error instanceof AdapterError || error instanceof UnsupportedError) throw error;
      throw new AdapterError(kind, `${description}: ${message(error)}`);
    }
  }

  /** Establishes a starting state. Never evidence for a rule. */
  setup(description: string, action: () => Promise<unknown>): Promise<void> {
    return this.step('setup', description, action);
  }

  /** Performs an adapter-supplied action that is part of the behavior under test. */
  act(description: string, action: () => Promise<unknown>): Promise<void> {
    return this.step('interaction', description, action);
  }

  /** Presses a key on whatever has focus. */
  press(key: string): Promise<void> {
    return this.step('interaction', `press ${key === ' ' ? 'Space' : key}`, () => this.page.keyboard.press(key));
  }

  /** Focuses an element as declared setup, and confirms it worked. */
  async setupFocus(locator: Locator, label: string): Promise<void> {
    await this.setup(`focus ${label}`, async () => {
      await locator.focus({ timeout: this.timeout });
      await settle(this.page);
      const focus = await focusRelativeTo(locator, label);
      if (!focus.isTarget) throw new AdapterError('setup', `${label} could not be focused; focus is on ${focus.description}.`);
    });
  }

  /** Waits until the observation holds. */
  eventually(observe: () => Promise<Observation>): Promise<Observation> {
    return eventually(this.page, this.timeout, observe);
  }

  /** Checks that something did not change: lets the page settle, then observes once. */
  async stillHolds(observe: () => Promise<Observation>): Promise<Observation> {
    await settle(this.page);
    return observe();
  }

  /**
   * Records an observation for a rule. A rule can be recorded several times; the first failure is kept.
   * Returns whether the observation held.
   */
  record(rule: RuleId, { ok, observed }: Observation): boolean {
    if (this.applies(rule) && this.results.get(rule)?.outcome !== 'fail') this.results.set(rule, { outcome: ok ? 'pass' : 'fail', observed });
    return ok;
  }

  /** Marks one rule as not evaluated. Keeps an existing failure. */
  block(rule: RuleId, reason: string): void {
    if (this.applies(rule) && this.results.get(rule)?.outcome !== 'fail') this.results.set(rule, { outcome: 'blocked', observed: reason });
  }

  /** Stops the scenario when a prerequisite does not hold. */
  require({ ok, observed }: Observation, prerequisite: string): void {
    if (!ok) throw new Halt(`${prerequisite} Observed: ${observed}.`);
  }
}

function decideApplicability<Adapter>(spec: ScenarioSpec<Adapter>, adapter: Adapter, options: ContractOptions): Map<RuleId, Applicability> {
  const decide = (rule: RuleId): Applicability => {
    const exclusion = options.exclude?.find((entry) => entry.rule === rule);
    if (exclusion) return { status: 'excluded', reason: exclusion.reason };
    const reason = spec.notApplicable?.(rule, adapter);
    return reason ? { status: 'profile', reason } : { status: 'applicable', reason: getRule(rule).applicability };
  };
  const primary = spec.primary && decide(spec.primary);
  return new Map(
    spec.rules.map((rule) => {
      const own = decide(rule);
      if (own.status === 'applicable' && primary && primary.status !== 'applicable') {
        return [rule, { status: primary.status, reason: `Depends on ${spec.primary}: ${primary.reason}` }];
      }
      return [rule, own];
    }),
  );
}

/** Turns an exception into results: the first unevaluated rule carries the cause, the others are blocked by it. */
function settleResults(context: ScenarioContext, applicable: readonly RuleId[], cause: unknown): void {
  const pending = applicable.filter((rule) => !context.results.has(rule));
  if (cause instanceof Halt) {
    for (const rule of pending) context.block(rule, message(cause));
    return;
  }
  if (cause === undefined) {
    for (const rule of pending) context.results.set(rule, { outcome: 'error', phase: 'observation', observed: 'The scenario ended without evaluating this rule.' });
    return;
  }
  // When every rule already has a result, the cause must still surface.
  const [first = applicable.at(-1), ...rest] = pending;
  if (first) {
    context.results.set(
      first,
      cause instanceof UnsupportedError
        ? { outcome: 'unsupported', observed: message(cause) }
        : { outcome: 'error', phase: cause instanceof AdapterError ? cause.phase : 'observation', observed: message(cause) },
    );
  }
  for (const rule of rest) context.block(rule, `Not evaluated because ${first} ended with: ${message(cause)}`);
}

function failureMessage(report: ScenarioReport): string {
  const problems = report.findings.filter((finding) => finding.outcome !== 'pass' && finding.outcome !== 'not-applicable');
  return [
    `${report.component}, ${report.contract}/${report.scenarioId}: ${report.outcome}`,
    ...problems.flatMap((finding) => [
      '',
      `  ${finding.outcome}${finding.phase ? ` (${finding.phase})` : ''}  ${finding.ruleId}`,
      `    expected  ${finding.expected}`,
      `    observed  ${finding.observed}`,
      `    source    ${finding.source.category}: ${finding.source.title}, ${finding.source.section}`,
      `              ${finding.source.url}`,
    ]),
    '',
    '  steps',
    ...report.steps.map((step, index) => `    ${index + 1}. ${step.kind}: ${step.description}`),
  ].join('\n');
}

export function defineContract<Adapter extends BaseAdapter>(
  kind: ContractKind,
  options: ContractOptions,
  profile: Record<string, string | boolean>,
  specs: readonly ScenarioSpec<Adapter>[],
): Contract<Adapter> {
  const { component, exclude = [], timeout = 2000 } = options;
  if (!component.trim()) throw new TypeError('component must be a non-empty identifier.');
  if (!(timeout > 0)) throw new TypeError('timeout must be a positive number of milliseconds.');
  for (const { rule, reason } of exclude) {
    if (!rules.some((candidate) => candidate.id === rule && candidate.contract === kind)) throw new TypeError(`"${rule}" is not a rule of the ${kind} contract.`);
    if (!reason.trim()) throw new TypeError(`The exclusion of "${rule}" needs a reason.`);
  }
  if (rules.filter((rule) => rule.contract === kind).every((rule) => exclude.some((entry) => entry.rule === rule.id))) {
    throw new TypeError(`The exclusions remove every rule of the ${kind} contract.`);
  }

  const plannedScenarios = specs.map((spec) => spec.id);

  const scenarios = specs.map((spec): Scenario<Adapter> => {
    const title = `${component}: ${spec.title}`;

    async function evaluate(adapter: Adapter, testInfo?: TestInfo): Promise<ScenarioReport> {
      const started = Date.now();
      const applicability = decideApplicability(spec, adapter, options);
      const applicable = spec.rules.filter((rule) => applicability.get(rule)?.status === 'applicable');
      const context = new ScenarioContext(adapter.page, timeout, new Set(applicable), new Set(exclude.map((entry) => entry.rule)));
      if (applicable.length) {
        let cause: unknown;
        try {
          await spec.run(context, adapter);
        } catch (error) {
          cause = error;
        }
        settleResults(context, applicable, cause);
      }
      const findings = spec.rules.map((ruleId): Finding => {
        const rule = getRule(ruleId);
        const status = applicability.get(ruleId) as Applicability;
        const result = context.results.get(ruleId) ?? { outcome: 'not-applicable' as const, observed: 'Not evaluated.' };
        return { ruleId, scenarioId: spec.id, applicability: status, source: spec.source ?? rule.source, expected: rule.expected, ...result };
      });
      const browser = adapter.page.context().browser();
      return {
        schemaVersion: '1.0',
        packageVersion,
        contract: kind,
        component,
        scenarioId: spec.id,
        title,
        profile,
        plannedScenarios,
        environment: { project: testInfo?.project.name ?? '', browser: browser?.browserType().name() ?? 'unknown', browserVersion: browser?.version() ?? 'unknown' },
        outcome: scenarioOutcome(findings),
        steps: context.steps,
        findings,
        volatile: { startedAt: new Date(started).toISOString(), durationMs: Date.now() - started, retry: testInfo?.retry ?? 0, artifacts: [] },
      };
    }

    async function run(testInfo: TestInfo, adapter: Adapter): Promise<ScenarioReport> {
      // Taken before the first await, so a failure points at the caller's test instead of this file.
      const site = new BehaviorContractError();
      Error.captureStackTrace(site, run);

      const report = await evaluate(adapter, testInfo);
      const passed = report.outcome === 'pass' || report.outcome === 'not-applicable';
      if (!passed && options.screenshotOnFailure) {
        const name = `${ATTACHMENT_PREFIX}${component}/${spec.id}.png`;
        try {
          await testInfo.attach(name, { body: await adapter.page.screenshot(), contentType: 'image/png' });
          report.volatile.artifacts.push(name);
        } catch (error) {
          report.volatile.artifacts.push(`screenshot failed: ${message(error)}`);
        }
      }
      await testInfo.attach(`${ATTACHMENT_PREFIX}${component}/${spec.id}`, { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
      if (report.outcome === 'not-applicable') testInfo.skip(true, report.findings[0]?.applicability.reason ?? 'No rule applies.');
      if (!passed) {
        const frames = (site.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
        site.message = failureMessage(report);
        site.stack = [`${site.name}: ${site.message}`, ...frames].join('\n');
        throw site;
      }
      return report;
    }

    return { id: spec.id, title, rules: spec.rules, run, evaluate: (adapter) => evaluate(adapter) };
  });

  return { kind, component, scenarios };
}
