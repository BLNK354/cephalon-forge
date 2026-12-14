import type { BuildConfiguration, BuildGoal } from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import { compareBuilds, type StatComparison } from "./compare";
import { survivableLevel } from "./level";
import { scoreGoals } from "./score";
import type { BuildEngineInput, EngineCatalog } from "./types";

/**
 * What one equipped mod, arcane or shard does for a build: the difference between the
 * build without it and the build as it is. In every pair, `without` comes first.
 */
export interface ItemExplanation {
  /** False when the item breaks a rule, so the calculation leaves it out. */
  counted: boolean;
  /** Stats it changes. `a` is the build without it, `b` with it. */
  stats: StatComparison[];
  /** Null when the number stays the same. */
  level: { without: number; with: number } | null;
  energyCost: { without: number; with: number } | null;
  /** Goal scores it changes, biggest change first. */
  scores: { goal: BuildGoal; without: number; with: number }[];
  /** How far over capacity the build would be without it (auras), or 0. */
  overCapacityWithout: number;
  /** It adds Ability Efficiency, but energy costs are already at their minimum without it. */
  efficiencyWasted: boolean;
  /** Its own effects that aren't calculated, as the game words them. */
  notCalculated: string[];
  /** It belongs to a mod set, whose bonus isn't calculated. */
  setBonus: boolean;
}

/** The same build with one slot emptied. The slot's polarity stays. */
function withoutItem(config: BuildConfiguration, slotId: string): BuildConfiguration {
  return {
    ...config,
    slots: config.slots.map((s) => (s.slotId === slotId ? { ...s, modId: null, rank: 0 } : s)),
    arcanes: config.arcanes.filter((s) => s.slotId !== slotId),
    shards: config.shards.filter((s) => s.slotId !== slotId),
  };
}

/** Explains the item in a slot, or returns null when the slot is empty. */
export function explainItem(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  slotId: string,
): ItemExplanation | null {
  const warframe = catalog.warframes.get(input.warframeId);
  const { slots, arcanes, shards } = input.configuration;
  const filled =
    slots.some((s) => s.slotId === slotId && s.modId) ||
    [...arcanes, ...shards].some((s) => s.slotId === slotId);
  if (!warframe || !filled) return null;

  const now = calculateBuild(input, catalog);
  const before = calculateBuild(
    { ...input, configuration: withoutItem(input.configuration, slotId) },
    catalog,
  );
  const changed = (without: number, withIt: number) =>
    without === withIt ? null : { without, with: withIt };

  const stats = compareBuilds(before, now, true).stats.filter(
    (s) => s.change && (s.change.percent !== 0 || s.change.flat !== 0),
  );
  const energyCost = changed(
    before.stats.energyCostMultiplier ?? 1,
    now.stats.energyCostMultiplier ?? 1,
  );
  const scoresNow = scoreGoals(now).scores;
  const own = now.coverage.filter((c) => c.slotId === slotId);
  const name = own[0]?.sourceName;

  return {
    counted: !now.errors.some((e) => e.slotId === slotId),
    stats,
    level: changed(survivableLevel(warframe, before).level, survivableLevel(warframe, now).level),
    energyCost,
    scores: scoreGoals(before)
      .scores.map((s, i) => ({ goal: s.goal, without: s.score, with: scoresNow[i]!.score }))
      .filter((s) => s.without !== s.with)
      .sort((a, b) => Math.abs(b.with - b.without) - Math.abs(a.with - a.without)),
    overCapacityWithout: now.capacity.remaining >= 0 ? Math.max(0, -before.capacity.remaining) : 0,
    efficiencyWasted:
      !energyCost && stats.some((s) => s.statId === "abilityEfficiency" && s.higher === "b"),
    notCalculated: own.flatMap((c) => (c.implementation !== "implemented" && c.text ? c.text : [])),
    setBonus: now.warnings.some(
      (w) => w.code === "SET_BONUS_NOT_CALCULATED" && !!name && w.message.startsWith(`${name} `),
    ),
  };
}
