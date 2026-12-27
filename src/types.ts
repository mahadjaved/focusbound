import type { TestInfo } from '@playwright/test';
import type { RuleId } from './rules.js';

export type ContractKind = 'dialog' | 'tabs';

/**
 * - `pass`: the applicable assertion ran and held.
 * - `fail`: the applicable behavior was observed to violate the contract.
 * - `not-applicable`: a documented profile condition, an undeclared optional capability or an explicit exclusion.
 * - `unsupported`: the library cannot measure this in the given environment.
 * - `blocked`: an earlier prerequisite did not hold, so the rule was never evaluated.
 * - `error`: setup, adapter or infrastructure failure. Not evidence about the component.
 */
export type Outcome = 'pass' | 'fail' | 'not-applicable' | 'unsupported' | 'blocked' | 'error';

/** Where an expectation comes from. Only `normative` rules restate what a specification asks of authors; their section says whether it is a MUST or a SHOULD. */
export type SourceCategory = 'normative' | 'apg-guidance' | 'profile-option' | 'application-specific' | 'library-policy';

export interface RuleSource {
  category: SourceCategory;
  title: string;
  url: string;
  section: string;
}

export interface Rule {
  id: RuleId;
  contract: ContractKind;
  title: string;
  expected: string;
  applicability: string;
  prerequisites: string;
  variations: string;
  source: RuleSource;
}

export interface Exclusion {
  rule: RuleId;
  /** Shown in every report. Required. */
  reason: string;
}

export interface Applicability {
  /** `profile`: ruled out by the profile or an undeclared capability. `excluded`: ruled out by `exclude`. */
  status: 'applicable' | 'profile' | 'excluded';
  reason: string;
}

export interface Finding {
  ruleId: RuleId;
  scenarioId: string;
  outcome: Outcome;
  applicability: Applicability;
  source: RuleSource;
  expected: string;
  observed: string;
  /** For `error`: which phase failed. */
  phase?: Phase;
}

export type Phase = 'configuration' | 'setup' | 'interaction' | 'observation';

export interface Step {
  /** `setup` establishes a starting state and is never evidence for a rule. `interaction` is the behavior under test. */
  kind: 'setup' | 'interaction';
  description: string;
}

export interface Environment {
  project: string;
  browser: string;
  browserVersion: string;
}

export interface ScenarioReport {
  schemaVersion: '1.0';
  packageVersion: string;
  contract: ContractKind;
  component: string;
  scenarioId: string;
  title: string;
  profile: Record<string, string | boolean>;
  /** Every scenario of the contract, so a consumer can tell when some never ran. */
  plannedScenarios: string[];
  environment: Environment;
  outcome: Outcome;
  steps: Step[];
  findings: Finding[];
  /** Everything that legitimately differs between two identical runs. */
  volatile: { startedAt: string; durationMs: number; retry: number; artifacts: string[] };
}

export interface ContractOptions {
  /** Stable identifier used in titles and reports. */
  component: string;
  exclude?: readonly Exclusion[];
  /** Upper bound in milliseconds for each awaited expectation. Default 2000. */
  timeout?: number;
  /** Attach a viewport screenshot when a scenario does not pass. Default false. */
  screenshotOnFailure?: boolean;
}

export interface Scenario<Adapter> {
  id: string;
  title: string;
  rules: readonly RuleId[];
  /**
   * Runs the scenario inside a Playwright test: attaches the report, throws unless every applicable rule passed,
   * and marks the test skipped when no rule applies.
   */
  run(testInfo: TestInfo, adapter: Adapter): Promise<ScenarioReport>;
  /** Runs the scenario and returns the report. Never throws for a finding and never attaches anything. */
  evaluate(adapter: Adapter): Promise<ScenarioReport>;
}

export interface Contract<Adapter> {
  kind: ContractKind;
  component: string;
  scenarios: readonly Scenario<Adapter>[];
}
