import type { BuildConfiguration, Mod, Warframe } from "@cephalon-forge/shared";
import type { FormaCount } from "../forma";
import type { SlotRelation } from "../polarity";
import type { RuleStatus } from "../rules/registry";
import type { SlotKind } from "../slots";

/** Game data the engine needs, passed in so the engine never loads anything itself. */
export interface EngineCatalog {
  warframes: ReadonlyMap<string, Warframe>;
  mods: ReadonlyMap<string, Mod>;
}

/** Input to every engine calculation (master plan §10.4). */
export interface BuildEngineInput {
  warframeId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

export interface BuildIssue {
  code: string;
  message: string;
  slotId?: string;
}

/** Whether the engine has code for an effect. */
export type ImplementationStatus = "implemented" | "partial" | "not_implemented";

/** Whether that code has been checked against known in-game reference values. */
export type VerificationStatus = "verified" | "unverified";

export interface EffectCoverage {
  effectId: string;
  implementation: ImplementationStatus;
  verification: VerificationStatus;
}

/** A game rule the calculation relied on, and how well it's verified. */
export interface RuleUsage {
  ruleId: string;
  summary: string;
  status: RuleStatus;
}

export interface SlotResult {
  slotId: string;
  kind: SlotKind;
  polarity: string | null;
  defaultPolarity: string | null;
  modId: string | null;
  rank: number;
  /** Capacity used (positive) or added (negative, aura). 0 when empty. */
  drain: number;
  relation: SlotRelation | null;
}

/** Output of the engine (master plan §10.5). */
export interface BuildCalculationResult {
  valid: boolean;
  capacity: {
    base: number;
    auraBonus: number;
    maximum: number;
    used: number;
    remaining: number;
  };
  slots: SlotResult[];
  forma: FormaCount;
  /** Stat calculations arrive in Milestone D. */
  stats: Record<string, number>;
  errors: BuildIssue[];
  warnings: BuildIssue[];
  coverage: EffectCoverage[];
  rules: RuleUsage[];
  calculationVersion: string;
}
