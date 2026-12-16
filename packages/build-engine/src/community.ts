import type { BuildConfiguration, BuildGoal } from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import type { StatId } from "./effects";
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

export function buildWeight(build: CountableBuild, currentVersion: string): number {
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
