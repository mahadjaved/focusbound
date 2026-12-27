export { defineDialogContract } from './contracts/dialog.js';
export type { DialogAdapter, DialogContractOptions, DialogProfile } from './contracts/dialog.js';
export { defineTabsContract } from './contracts/tabs.js';
export type { TabEntry, TabsAdapter, TabsContractOptions, TabsProfile } from './contracts/tabs.js';
export { BehaviorContractError } from './errors.js';
export { aggregateReports, renderMarkdown } from './report.js';
export type { AggregateReport, Verdict } from './report.js';
export { rules } from './rules.js';
export type { DialogRuleId, RuleId, TabsRuleId } from './rules.js';
export type {
  Applicability,
  Contract,
  ContractKind,
  ContractOptions,
  Environment,
  Exclusion,
  Finding,
  Outcome,
  Phase,
  Rule,
  RuleSource,
  Scenario,
  ScenarioReport,
  SourceCategory,
  Step,
} from './types.js';
