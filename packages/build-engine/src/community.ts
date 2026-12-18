import {
  RIVEN_MOD_ID,
  type BuildConfiguration,
  type BuildGoal,
  type WeaponBuildGoal,
} from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import { calculateWeaponBuild, type WeaponCatalog } from "./weapon";
import type { StatId } from "./effects";
import { GOAL_RULES, type GoalRule } from "./score";
import type { EngineCatalog } from "./types";

/*
 * What well-liked player builds use, per Warframe and goal. This is the site "learning from
 * players": plain counting, done once a day on the server, so every number can be traced
 * back to builds. See docs/plans/community-learning.md.
 *
 * - Only published builds with at least MIN_LIKES likes count.
 * - Each author counts once per Warframe and goal: their most-liked build there.
 * - A build's weight is its likes, doubled when a moderator picked it, and halved for each
 *   game data version it's behind, so the counts follow the game.
 * - A Warframe and goal is only "ready" with enough builds and authors behind it.
 */

export const COMMUNITY_RULES = {
  /** Likes a build needs to count at all. */
  minLikes: 3,
  /** Builds (before keeping one per author) a Warframe and goal needs to be ready. */
  minBuilds: 20,
  /** Different authors it needs to be ready. */
  minAuthors: 10,
  /** Items used by fewer than this share of the weight are left out. */
  minShare: 0.1,
  /** Most items kept per kind. */
  maxItems: 30,
} as const;

export interface CountableBuild {
  warframeId: string;
  goal: BuildGoal;
  authorId: string;
  likeCount: number;
  picked: boolean;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

export interface ItemShare {
  id: string;
  /** Share of the weight of counted builds that use it, 0 to 1. */
  share: number;
}

export interface ShardShare {
  shardId: string;
  effectId: string;
  /** Average number of these per counted build, weighted, 0 to 5. */
  perBuild: number;
}

export const ABILITY_STATS = [
  "abilityStrength",
  "abilityDuration",
  "abilityEfficiency",
  "abilityRange",
] as const satisfies readonly StatId[];
export type AbilityStat = (typeof ABILITY_STATS)[number];

export interface GoalStats {
  /** Builds with enough likes, before keeping one per author. */
  builds: number;
  /** Different authors, which is also the number of builds counted. */
  authors: number;
  likes: number;
  ready: boolean;
  mods: ItemShare[];
  arcanes: ItemShare[];
  shards: ShardShare[];
  /** Weighted average of each ability stat, as a total (1.3 = 130%). */
  abilityStats: Record<AbilityStat, number>;
}

export interface WarframeStats {
  warframeId: string;
  goals: Partial<Record<BuildGoal, GoalStats>>;
}

/** "v2" → 2. Versions the site doesn't recognise count as current. */
const versionNumber = (v: string) => Number(/^v(\d+)$/.exec(v)?.[1] ?? NaN);

export function buildWeight(
  build: Pick<CountableBuild, "likeCount" | "picked" | "gameDataVersion">,
  currentVersion: string,
): number {
  const behind = versionNumber(currentVersion) - versionNumber(build.gameDataVersion);
  const age = Number.isFinite(behind) && behind > 0 ? 0.5 ** behind : 1;
  return build.likeCount * (build.picked ? 2 : 1) * age;
}

const round = (n: number, places = 4) => Math.round(n * 10 ** places) / 10 ** places;

function topShares(weights: Map<string, number>, total: number): ItemShare[] {
  return [...weights]
    .map(([id, w]) => ({ id, share: round(w / total) }))
    .filter((i) => i.share >= COMMUNITY_RULES.minShare)
    .sort((a, b) => b.share - a.share || a.id.localeCompare(b.id))
    .slice(0, COMMUNITY_RULES.maxItems);
}

/** Counts the given published builds. Builds the engine finds broken are skipped. */
export function countPlayerBuilds(
  builds: readonly CountableBuild[],
  catalog: EngineCatalog,
  currentVersion: string,
): WarframeStats[] {
  // Warframe → goal → author → their best build.
  const groups = new Map<
    string,
    Map<BuildGoal, { builds: number; best: Map<string, CountableBuild> }>
  >();
  for (const b of builds) {
    if (b.likeCount < COMMUNITY_RULES.minLikes || !catalog.warframes.has(b.warframeId)) continue;
    const byGoal = groups.get(b.warframeId) ?? new Map();
    groups.set(b.warframeId, byGoal);
    const group = byGoal.get(b.goal) ?? { builds: 0, best: new Map<string, CountableBuild>() };
    byGoal.set(b.goal, group);
    group.builds++;
    const theirs = group.best.get(b.authorId);
    if (!theirs || buildWeight(b, currentVersion) > buildWeight(theirs, currentVersion)) {
      group.best.set(b.authorId, b);
    }
  }

  const out: WarframeStats[] = [];
  for (const [warframeId, byGoal] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const goals: WarframeStats["goals"] = {};
    for (const [goal, group] of byGoal) {
      const mods = new Map<string, number>();
      const arcanes = new Map<string, number>();
      const shards = new Map<string, number>();
      const sums = Object.fromEntries(ABILITY_STATS.map((s) => [s, 0])) as Record<
        AbilityStat,
        number
      >;
      let total = 0;
      let likes = 0;
      let authors = 0;

      for (const b of group.best.values()) {
        const result = calculateBuild(
          { warframeId, gameDataVersion: b.gameDataVersion, configuration: b.configuration },
          catalog,
        );
        if (result.errors.length > 0) continue;
        const w = buildWeight(b, currentVersion);
        if (w <= 0) continue;
        total += w;
        likes += b.likeCount;
        authors++;
        // Each item once per build, so a mod can't be counted twice.
        for (const id of new Set(b.configuration.slots.map((s) => s.modId).filter(Boolean))) {
          mods.set(id!, (mods.get(id!) ?? 0) + w);
        }
        for (const id of new Set(b.configuration.arcanes.map((a) => a.arcaneId).filter(Boolean))) {
          arcanes.set(id!, (arcanes.get(id!) ?? 0) + w);
        }
        for (const s of b.configuration.shards) {
          if (!s.shardId || !s.configuration) continue;
          const key = `${s.shardId}|${s.configuration}`;
          shards.set(key, (shards.get(key) ?? 0) + w);
        }
        for (const stat of ABILITY_STATS) {
          const value = result.statLines.find((l) => l.statId === stat)?.value ?? 1;
          sums[stat] += value * w;
        }
      }
      if (total === 0) continue;

      goals[goal] = {
        builds: group.builds,
        authors,
        likes,
        ready: group.builds >= COMMUNITY_RULES.minBuilds && authors >= COMMUNITY_RULES.minAuthors,
        mods: topShares(mods, total),
        arcanes: topShares(arcanes, total),
        shards: [...shards]
          .map(([key, w]) => {
            const [shardId, effectId] = key.split("|") as [string, string];
            return { shardId, effectId, perBuild: round(w / total, 2) };
          })
          .filter((s) => s.perBuild >= COMMUNITY_RULES.minShare)
          .sort((a, b) => b.perBuild - a.perBuild || a.shardId.localeCompare(b.shardId)),
        abilityStats: Object.fromEntries(
          ABILITY_STATS.map((s) => [s, round(sums[s] / total)]),
        ) as Record<AbilityStat, number>,
      };
    }
    if (Object.keys(goals).length > 0) out.push({ warframeId, goals });
  }
  return out;
}

// ── Weapons ──────────────────────────────────────────────────────────────────

export interface CountableWeaponBuild {
  weaponId: string;
  goal: WeaponBuildGoal;
  authorId: string;
  likeCount: number;
  picked: boolean;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

/** Weapons have no shards or ability stats: only mods and arcanes are counted. */
export interface WeaponGoalStats {
  builds: number;
  authors: number;
  likes: number;
  ready: boolean;
  /** Never the Riven: each one is its owner's own. */
  mods: ItemShare[];
  arcanes: ItemShare[];
}

export interface WeaponPlayerStats {
  weaponId: string;
  goals: Partial<Record<WeaponBuildGoal, WeaponGoalStats>>;
}

/**
 * Counts published weapon builds the same way as Warframe builds: liked ones only, one per
 * author for each weapon and goal, weighted by likes, picks and data age.
 */
export function countPlayerWeaponBuilds(
  builds: readonly CountableWeaponBuild[],
  catalog: WeaponCatalog,
  currentVersion: string,
): WeaponPlayerStats[] {
  type Group = { builds: number; best: Map<string, CountableWeaponBuild> };
  const groups = new Map<string, Map<WeaponBuildGoal, Group>>();
  for (const b of builds) {
    if (b.likeCount < COMMUNITY_RULES.minLikes || !catalog.weapons.has(b.weaponId)) continue;
    const byGoal = groups.get(b.weaponId) ?? new Map<WeaponBuildGoal, Group>();
    groups.set(b.weaponId, byGoal);
    const group = byGoal.get(b.goal) ?? { builds: 0, best: new Map() };
    byGoal.set(b.goal, group);
    group.builds++;
    const theirs = group.best.get(b.authorId);
    if (!theirs || buildWeight(b, currentVersion) > buildWeight(theirs, currentVersion)) {
      group.best.set(b.authorId, b);
    }
  }

  const out: WeaponPlayerStats[] = [];
  for (const [weaponId, byGoal] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const goals: WeaponPlayerStats["goals"] = {};
    for (const [goal, group] of byGoal) {
      const mods = new Map<string, number>();
      const arcanes = new Map<string, number>();
      let total = 0;
      let likes = 0;
      let authors = 0;
      for (const b of group.best.values()) {
        const result = calculateWeaponBuild(
          { weaponId, gameDataVersion: b.gameDataVersion, configuration: b.configuration },
          catalog,
        );
        if (result.errors.length > 0) continue;
        const w = buildWeight(b, currentVersion);
        if (w <= 0) continue;
        total += w;
        likes += b.likeCount;
        authors++;
        const modIds = b.configuration.slots.map((s) => s.modId);
        for (const id of new Set(modIds.filter((id) => id && id !== RIVEN_MOD_ID))) {
          mods.set(id!, (mods.get(id!) ?? 0) + w);
        }
        for (const id of new Set(b.configuration.arcanes.map((a) => a.arcaneId).filter(Boolean))) {
          arcanes.set(id!, (arcanes.get(id!) ?? 0) + w);
        }
      }
      if (total === 0) continue;
      goals[goal] = {
        builds: group.builds,
        authors,
        likes,
        ready: group.builds >= COMMUNITY_RULES.minBuilds && authors >= COMMUNITY_RULES.minAuthors,
        mods: topShares(mods, total),
        arcanes: topShares(arcanes, total),
      };
    }
    if (Object.keys(goals).length > 0) out.push({ weaponId, goals });
  }
  return out;
}

/**
 * Points the build maker adds for a mod in every counted build (a mod in 40% of them gets
 * 40% of this). Only used to choose mods: it's never part of a shown score.
 */
export const PLAYER_BONUS = 12;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * The goal's weights and targets, bent towards what liked builds for one Warframe reach.
 * Ability stats players push past this site's target get more points and a higher target;
 * ones they leave alone or give up get fewer points and a target near what they reach.
 * The ability stats' points add up to the same total as before, and the rest stays as is,
 * so builds still answer the goal. Only used to choose mods: shown scores use GOAL_RULES.
 */
export function playerRule(goal: BuildGoal, stats: GoalStats): GoalRule {
  const base = GOAL_RULES[goal];
  const measures: GoalRule["measures"] = { ...base.measures };
  const ability = ABILITY_STATS.filter((s) => base.measures[s]);
  const before = ability.reduce((sum, s) => sum + base.measures[s]!.points, 0);
  const weights = ability.map((s) => {
    const { points, target } = base.measures[s]!;
    const reach = stats.abilityStats?.[s] ?? 1;
    // 0.4 is where ability stats start earning points (see score.ts).
    return { s, points: points * clamp((reach - 0.4) / (target - 0.4), 0.2, 1.5), reach };
  });
  const after = weights.reduce((sum, w) => sum + w.points, 0);
  for (const w of weights) {
    measures[w.s] = {
      points: after > 0 ? (w.points * before) / after : base.measures[w.s]!.points,
      target: round(clamp(w.reach, 0.7, 3), 2),
    };
  }
  return { measures, notSeen: base.notSeen };
}
