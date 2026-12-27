import type { Phase } from './types.js';

/** The scenario could not be carried out. Reported as `error`, never as a component failure. */
export class AdapterError extends Error {
  override name = 'AdapterError';
  constructor(
    readonly phase: Phase,
    message: string,
  ) {
    super(message);
  }
}

/** The environment is outside what the library can observe. Reported as `unsupported`. */
export class UnsupportedError extends Error {
  override name = 'UnsupportedError';
}

/** A prerequisite did not hold. Remaining rules become `blocked`. Internal control flow. */
export class Halt extends Error {
  override name = 'Halt';
}

/** Thrown by `Scenario.run()` when an applicable rule did not pass. */
export class BehaviorContractError extends Error {
  override name = 'BehaviorContractError';
}
