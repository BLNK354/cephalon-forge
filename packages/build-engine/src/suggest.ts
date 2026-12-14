import type { BuildGoal, Mod } from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import { compareBuilds, type StatComparison } from "./compare";
import { slotCompatibility } from "./compatibility";
import { setMod } from "./configuration";
import { isLikelySetMod, rankEffects } from "./effects";
import { modFamily } from "./families";
import { modDrain } from "./polarity";
import { EXILUS_UNCONFIRMED } from "./rules/registry";
import { scoreBuild } from "./score";
import type { BuildCalculationResult, BuildEngineInput, EngineCatalog, SlotResult } from "./types";

/** One change that raises the build's goal score and fits the capacity it has now. */
export interface ModSuggestion {
  /** Into an empty slot, instead of another mod, or the equipped mod at a higher rank. */
  kind: "add" | "swap" | "rank";
  modId: string;
  slotId: string;
  rank: number;
  /** The mod it takes the place of, for swaps. */
  replacesId: string | null;
  /** Points added to the goal score. */
  gain: number;
  /** Capacity left afterwards. */
  capacityLeft: number;
  /** Stats that change. `a` is the build now, `b` with the change. */
  stats: StatComparison[];
}

export interface ModSuggestions {
  /** Most points first, one per mod family (Flow or Primed Flow, not both). */
  suggestions: ModSuggestion[];
  /** A mod that would add more than any suggestion, if it weren't for its capacity. */
  tooExpensive: { modId: string; gain: number; missing: number } | null;
}

const changedStats = (a: BuildCalculationResult, b: BuildCalculationResult) =>
  compareBuilds(a, b, true).stats.filter(
    (s) => s.change && (s.change.percent !== 0 || s.change.flat !== 0),
  );

/**
 * Tries every mod that fits the Warframe and keeps those that raise the goal score.
 *
 * Mods are tried at their highest rank, in the slots and polarities the build has now.
 * It never suggests replacing a mod whose effects aren't all calculated: the score can't
 * see what would be lost. An invalid build gets no suggestions, since its numbers don't
 * include everything in it.
 */
export function suggestMods(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  goal: BuildGoal,
  options: { exclude?: ReadonlySet<string>; limit?: number } = {},
): ModSuggestions {
  const { exclude, limit = 5 } = options;
  const warframe = catalog.warframes.get(input.warframeId);
  const now = calculateBuild(input, catalog);
  if (!warframe || !now.valid) return { suggestions: [], tooExpensive: null };
  const score = scoreBuild(now, goal).score;

  const equippedAt = new Map<string, SlotResult>();
  const replaceable = new Set<string>();
  for (const slot of now.slots) {
    const mod = slot.modId ? catalog.mods.get(slot.modId) : undefined;
    if (!mod) continue;
    equippedAt.set(modFamily(mod), slot);
    const unseen = now.coverage.some(
      (c) => c.slotId === slot.slotId && c.implementation !== "implemented",
    );
    if (!unseen && !isLikelySetMod(mod)) replaceable.add(slot.slotId);
  }

  const attempt = (mod: Mod, slot: SlotResult) => {
    const configuration = setMod(input.configuration, slot.slotId, mod.id, mod.maxRank);
    const result = calculateBuild({ ...input, configuration }, catalog);
    const gain = scoreBuild(result, goal).score - score;
    const kind = !slot.modId ? "add" : slot.modId === mod.id ? "rank" : "swap";
    const suggestion: ModSuggestion = {
      kind,
      modId: mod.id,
      slotId: slot.slotId,
      rank: mod.maxRank,
      replacesId: kind === "swap" ? slot.modId : null,
      gain,
      capacityLeft: result.capacity.remaining,
      stats: [],
    };
    return { result, suggestion };
  };
  type Attempt = ReturnType<typeof attempt>;
  const better = (a: Attempt, b: Attempt) =>
    b.suggestion.gain - a.suggestion.gain || b.suggestion.capacityLeft - a.suggestion.capacityLeft;

  const best = new Map<string, Attempt>();
  let tooExpensive: ModSuggestions["tooExpensive"] = null;

  for (const mod of catalog.mods.values()) {
    // Flawed mods are weak copies that new players are given, not something to aim for.
    if (exclude?.has(mod.id) || mod.sourceVariant === "beginner") continue;
    // A mod with no calculated effect can't change the score.
    if (rankEffects(mod, mod.maxRank).effects.length === 0) continue;
    const family = modFamily(mod);
    const fits = (slot: SlotResult) =>
      !slotCompatibility(mod, slot.kind, warframe) &&
      !(slot.kind === "exilus" && EXILUS_UNCONFIRMED.has(mod.name));
    const cost = (slot: SlotResult) =>
      // At the same cost, the Exilus slot leaves a normal one free.
      modDrain(mod, mod.maxRank, slot.polarity).drain - (slot.kind === "exilus" ? 0.5 : 0);

    const own = equippedAt.get(family);
    const tries: Attempt[] = [];
    const empty = own
      ? undefined
      : now.slots.filter((s) => !s.modId && fits(s)).sort((a, b) => cost(a) - cost(b))[0];
    if (empty) {
      const added = attempt(mod, empty);
      const { gain, capacityLeft } = added.suggestion;
      if (added.result.valid) tries.push(added);
      else if (capacityLeft < 0 && gain > (tooExpensive?.gain ?? 0)) {
        tooExpensive = { modId: mod.id, gain, missing: -capacityLeft };
      }
    }
    if (tries.length === 0) {
      // Two mods of one family can't be equipped, so a variant can only replace its own.
      const slots = own ? [own] : now.slots.filter((s) => s.modId);
      for (const slot of slots) {
        const rankUp = slot.modId === mod.id && slot.rank < mod.maxRank;
        const swap = slot.modId !== mod.id && replaceable.has(slot.slotId);
        if ((rankUp || swap) && fits(slot)) tries.push(attempt(mod, slot));
      }
    }
    for (const t of tries) {
      const known = best.get(family);
      if (!t.result.valid || t.suggestion.gain < 1) continue;
      if (!known || better(known, t) > 0) best.set(family, t);
    }
  }

  const suggestions = [...best.values()]
    .sort((a, b) => better(a, b) || a.suggestion.modId.localeCompare(b.suggestion.modId))
    .slice(0, limit)
    .map(({ result, suggestion }) => ({ ...suggestion, stats: changedStats(now, result) }));
  if (tooExpensive && tooExpensive.gain <= (suggestions[0]?.gain ?? 0)) tooExpensive = null;
  return { suggestions, tooExpensive };
}
