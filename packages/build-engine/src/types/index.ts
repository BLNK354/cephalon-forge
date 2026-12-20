import type { Arcane, BuildConfiguration, Mod, Shard, Warframe } from "@cephalon-forge/shared";
import type { FormaCount } from "../forma";
import type { SlotRelation } from "../polarity";
import type { RuleStatus } from "../rules/registry";
import type { SlotKind } from "../slots";

/** Game data the engine needs, passed in so the engine never loads anything itself. */
export interface EngineCatalog {
  warframes: ReadonlyMap<string, Warframe>;
  mods: ReadonlyMap<string, Mod>;
  arcanes: ReadonlyMap<string, Arcane>;
  shards: ReadonlyMap<string, Shard>;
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
  /** Where the effect comes from. */
  sourceKind: "mod" | "arcane" | "shard" | "aura";
  sourceId: string;
  sourceName: string;
  slotId?: string;
  /** The source effect text this entry is about. */
  text?: string;
  /** Why an effect isn't counted, for effects the calculator leaves out on purpose. */
  reason?: string;
}

/** One calculated stat, with enough detail to explain it. */
export interface StatLine {
  statId: string;
  label: string;
  group: "ability" | "survivability" | "movement";
  /** Sum of percent bonuses as a fraction (+0.3 = +30%). */
  bonus: number;
  /** Flat amount added after percent bonuses (Archon Shards, arcane revives). */
  flat: number;
  /** Final value, or null when the base isn't known (rank 30 survivability stats). */
  value: number | null;
  base: number | null;
  /**
   * percent: 1 = 100%. multiplier: plain number. bonus: only `bonus` and `flat`
   * are meaningful. count: only `flat` is.
   */
  unit: "percent" | "multiplier" | "bonus" | "count";
  /** For Ability Efficiency: energy cost relative to base, max(2 − E, 0.25). */
  energyCostMultiplier?: number;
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

export interface ArcaneSlotResult {
  slotId: string;
  arcaneId: string | null;
  rank: number;
}

export interface ShardSlotResult {
  slotId: string;
  shardId: string | null;
  effectId: string | null;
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
  /** Every arcane and shard slot, empty ones included. */
  arcanes: ArcaneSlotResult[];
  shards: ShardSlotResult[];
  forma: FormaCount;
  /** Flat map of calculated values (ability stats as fractions, e.g. 1.3 = 130%). */
  stats: Record<string, number>;
  statLines: StatLine[];
  errors: BuildIssue[];
  warnings: BuildIssue[];
  coverage: EffectCoverage[];
  rules: RuleUsage[];
  calculationVersion: string;
}
