import type { BuildConfiguration, BuildGoal } from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import { setMod } from "./configuration";
import { rankEffects } from "./effects";
import { modFamily } from "./families";
import {
  buildPicks,
  makeAt,
  searchFor,
  type Judge,
  type MadeBuild,
  type MakeBuildsOptions,
} from "./generate";
import { survivableLevel } from "./level";
import { scoreBuild } from "./score";
import { slotLayout, type SlotKind } from "./slots";
import type { BuildEngineInput, EngineCatalog } from "./types";

/*
 * Remixes: someone's build changed to fit a player's limits and goal, keeping as much of
 * it as makes sense. The build maker's search does the work, starting from the original's
 * mods instead of an empty build. Keeping an original mod is worth points while choosing
 * (never in the shown score), so mods are only swapped when the swap clearly helps.
 * See docs/plans/remix.md.
 */

/** Points for each original mod a remix keeps, while choosing. */
export const KEEP_POINTS = {
  /** "Closest to the original": a swap must add this many points to happen. */
  closest: 8,
  /** "Best for the goal": just enough to prefer the original on a tie. */
  goal: 1,
} as const;

export type RemixKind = "closest" | "goal" | "forma";

export const REMIX_KINDS: Record<RemixKind, string> = {
  closest: "Closest to the original",
  goal: "Best for the goal",
  forma: "Fewer Forma",
};

/** Why an original mod isn't in the remix. */
export type RemovedReason =
  /** On the player's missing-mods list. */
  | "missing"
  /** The original needs more Forma than the limit, and this had to go. */
  | "forma"
  /** The original is over capacity or breaks a rule, and this had to go. */
  | "capacity"
  /** Something else adds more to the goal. */
  | "goal";

export type RemixChange =
  | {
      kind: "removed";
      modId: string;
      reason: RemovedReason;
      /** The mod that took its place, if one of the same kind (aura, exilus, normal) did. */
      by?: string;
    }
  | {
      kind: "added";
      modId: string;
      slotId: string;
      /** The mod it took the place of, if any. */
      replaces?: string;
      /** Goal score with it, minus without it: what it adds to the shown score. */
      points: number;
    };

export interface RemixNumbers {
  score: number;
  forma: number;
  capacityLeft: number;
  level: number;
  valid: boolean;
}

export interface RemixedBuild extends MadeBuild {
  remixKind: RemixKind;
  changes: RemixChange[];
  before: RemixNumbers;
  after: RemixNumbers;
}

export type RemixOptions = Omit<MakeBuildsOptions, "keepMods">;

function numbers(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  goal: BuildGoal,
  configuration: BuildConfiguration,
): RemixNumbers {
  const warframe = catalog.warframes.get(input.warframeId)!;
  const result = calculateBuild({ ...input, configuration }, catalog);
  return {
    score: scoreBuild(result, goal).score,
    forma: result.forma.total,
    capacityLeft: result.capacity.remaining,
    level: survivableLevel(warframe, result).level,
    valid: result.valid,
  };
}

/**
 * Up to three remixes of the build in `input`: closest to it, best for the goal, and with
 * fewer Forma, each within the limits in `options`. Ones with the same mods are shown once.
 * Arcanes, shards and the Reactor stay as the original has them; empty arcane and shard
 * slots are filled if `options` asks, as in the build maker.
 */
export function remixBuild(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  goal: BuildGoal,
  options: RemixOptions,
): RemixedBuild[] {
  const warframe = catalog.warframes.get(input.warframeId);
  if (!warframe) return [];
  const maxForma = Math.max(0, Math.floor(options.maxForma));
  const exclude = options.exclude ?? new Set<string>();
  const original = buildPicks(input.configuration, catalog, warframe, false);
  const originalIds = new Set(original.map((p) => p.mod.id));
  const search = searchFor(
    warframe,
    catalog,
    goal,
    options,
    original.filter((p) => !exclude.has(p.mod.id)),
  );
  const judge =
    (keep: number): Judge =>
    (result, configuration) =>
      search.judge(result, configuration) +
      keep * configuration.slots.filter((s) => s.modId && originalIds.has(s.modId)).length;

  const before = numbers(input, catalog, goal, input.configuration);
  const tries: [RemixKind, number, number][] = [
    ["closest", maxForma, KEEP_POINTS.closest],
    ["goal", maxForma, KEEP_POINTS.goal],
  ];
  if (maxForma > 0) tries.push(["forma", Math.floor(maxForma / 2), KEEP_POINTS.closest]);

  const remixes: RemixedBuild[] = [];
  const seen = new Set<string>();
  for (const [remixKind, budget, keep] of tries) {
    const one = makeAt(input, catalog, warframe, goal, options, search, budget, judge(keep));
    if (!one || seen.has(one.key)) continue;
    seen.add(one.key);
    remixes.push({
      ...one.made,
      remixKind,
      changes: changesFrom(input, catalog, goal, one.made.configuration, exclude, {
        overForma: before.forma > budget,
        broken: !before.valid,
      }),
      before,
      after: numbers(input, catalog, goal, one.made.configuration),
    });
  }
  // "Fewer Forma" is only worth showing if it does use fewer.
  return remixes.filter(
    (r) => r.remixKind !== "forma" || remixes.every((o) => o === r || r.forma < o.forma),
  );
}

/** Every mod that differs between the original and a remix, and why. */
function changesFrom(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  goal: BuildGoal,
  remixed: BuildConfiguration,
  exclude: ReadonlySet<string>,
  why: { overForma: boolean; broken: boolean },
): RemixChange[] {
  const warframe = catalog.warframes.get(input.warframeId)!;
  const kinds = new Map(slotLayout(warframe).map((s) => [s.slotId, s.kind]));
  const mods = (c: BuildConfiguration) =>
    c.slots
      .filter((s) => s.modId)
      .map((s) => ({ modId: s.modId!, slotId: s.slotId, kind: kinds.get(s.slotId) as SlotKind }));
  const before = mods(input.configuration);
  const after = mods(remixed);
  const removed = before.filter((b) => !after.some((a) => a.modId === b.modId));
  const added = after.filter((a) => !before.some((b) => b.modId === a.modId));

  // Pair removed and added mods of the same kind (aura, exilus, normal): "X replaced by Y".
  // The most alike first: the same mod in another version, then the most stats in common.
  const stats = (id: string) => {
    const mod = catalog.mods.get(id);
    return new Set(mod ? rankEffects(mod, mod.maxRank).effects.map((e) => e.stat) : []);
  };
  const family = (id: string) => {
    const mod = catalog.mods.get(id);
    return mod ? modFamily(mod) : id;
  };
  const likeness = (r: string, a: string) => {
    if (family(r) === family(a)) return 100;
    const sa = stats(a);
    return [...stats(r)].filter((x) => sa.has(x)).length;
  };
  const pairs = removed
    .flatMap((r) =>
      added
        .filter((a) => a.kind === r.kind)
        .map((a) => ({ r, a, like: likeness(r.modId, a.modId) })),
    )
    .sort((x, y) => y.like - x.like);
  const by = new Map<string, string>();
  const replaces = new Map<string, string>();
  for (const { r, a } of pairs) {
    if (by.has(r.modId) || replaces.has(a.modId)) continue;
    by.set(r.modId, a.modId);
    replaces.set(a.modId, r.modId);
  }

  const score = (c: BuildConfiguration) =>
    scoreBuild(calculateBuild({ ...input, configuration: c }, catalog), goal).score;
  const full = score(remixed);
  const changes: RemixChange[] = removed.map((r) => ({
    kind: "removed",
    modId: r.modId,
    reason: exclude.has(r.modId)
      ? "missing"
      : why.overForma
        ? "forma"
        : why.broken
          ? "capacity"
          : "goal",
    ...(by.has(r.modId) && { by: by.get(r.modId) }),
  }));
  for (const a of added) {
    changes.push({
      kind: "added",
      modId: a.modId,
      slotId: a.slotId,
      ...(replaces.has(a.modId) && { replaces: replaces.get(a.modId) }),
      points: full - score(setMod(remixed, a.slotId, null)),
    });
  }
  return changes;
}
