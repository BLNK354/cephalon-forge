import type { BuildCalculationResult, BuildIssue } from "./types";

/**
 * Errors that mean the configuration itself is corrupt (unknown ids, ranks or
 * polarities the game doesn't have). A build with these must not be saved.
 * Gameplay problems (over capacity, a variant clash) are fine to save as a draft.
 */
export const DATA_INTEGRITY_ERRORS: ReadonlySet<string> = new Set([
  "UNKNOWN_WARFRAME",
  "UNKNOWN_WEAPON",
  "UNKNOWN_COMPANION",
  "UNKNOWN_PART",
  "WRONG_PART",
  "NOT_MODULAR",
  "NO_SHARD_SLOTS",
  "UNKNOWN_MOD",
  "INVALID_SLOT",
  "DUPLICATE_SLOT",
  "INVALID_RANK",
  "INVALID_POLARITY",
  "UNKNOWN_ARCANE",
  "UNKNOWN_SHARD",
  "INVALID_SHARD_EFFECT",
]);

export function blockingSaveErrors(result: Pick<BuildCalculationResult, "errors">): BuildIssue[] {
  return result.errors.filter((e) => DATA_INTEGRITY_ERRORS.has(e.code));
}
