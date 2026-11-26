import type { BuildCalculationResult } from "./types";

export * from "./types";

/**
 * Version of the calculation rules. Saved builds record it so results can be
 * reproduced and old builds flagged when the rules change.
 */
export const CALCULATION_VERSION = "0.0.0";

/**
 * Placeholder until Milestone C/D. It returns an honest "not calculated"
 * result instead of made-up numbers, so callers can be wired up early.
 */
export function notCalculatedResult(): BuildCalculationResult {
  return {
    valid: false,
    capacity: { used: 0, maximum: 0, remaining: 0 },
    stats: {},
    errors: [],
    warnings: [
      {
        code: "ENGINE_NOT_IMPLEMENTED",
        message: "Build calculations are not implemented yet.",
      },
    ],
    coverage: [],
    calculationVersion: CALCULATION_VERSION,
  };
}
