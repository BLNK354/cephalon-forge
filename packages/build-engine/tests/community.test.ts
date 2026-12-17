import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { BuildGoal } from "@cephalon-forge/shared";
import {
  buildWeight,
  COMMUNITY_RULES,
  countPlayerBuilds,
  GOAL_RULES,
  playerRule,
  createConfiguration,
  setArcane,
  setMod,
  setShard,
  type CountableBuild,
  type EngineCatalog,
} from "../src";

const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

/** A made-up published build. Range builds use Stretch, the others Intensify. */
function build(
  n: number,
  extra: Partial<CountableBuild> & { range?: boolean } = {},
): CountableBuild {
  const { range = false, ...rest } = extra;
  const warframeId = rest.warframeId ?? "saryn-prime";
  let c = createConfiguration(catalog.warframes.get(warframeId)!);
  c = setMod(c, "mod-1", range ? "stretch" : "intensify", 5);
  c = setArcane(c, "arcane-1", "molt-augmented", 5);
  c = setShard(c, "shard-1", { shardId: "crimson-archon-shard", effectId: "ability-strength" });
  return {
    warframeId,
    goal: "nuke" as BuildGoal,
    authorId: `author-${n}`,
    likeCount: 5,
    picked: false,
    gameDataVersion: "v2",
    configuration: c,
    ...rest,
  };
}

const many = (count: number, extra: Parameters<typeof build>[1] = {}) =>
  Array.from({ length: count }, (_, i) => build(i, extra));

describe("counting player builds", () => {
  it("counts what liked builds use, and is ready with enough builds and authors", () => {
    const [saryn] = countPlayerBuilds(many(COMMUNITY_RULES.minBuilds), catalog, "v2");
    const nuke = saryn!.goals.nuke!;
    expect(nuke).toMatchObject({ builds: 20, authors: 20, likes: 100, ready: true });
    expect(nuke.mods).toEqual([{ id: "intensify", share: 1 }]);
    expect(nuke.arcanes).toEqual([{ id: "molt-augmented", share: 1 }]);
    expect(nuke.shards).toEqual([
      { shardId: "crimson-archon-shard", effectId: "ability-strength", perBuild: 1 },
    ]);
    expect(nuke.abilityStats.abilityStrength).toBeGreaterThan(1.3);
    expect(nuke.abilityStats.abilityRange).toBe(1);
  });

  it("isn't ready with too few builds or authors", () => {
    expect(countPlayerBuilds(many(19), catalog, "v2")[0]!.goals.nuke!.ready).toBe(false);
    // 30 builds, but only 5 authors.
    const fewAuthors = many(30).map((b, i) => ({ ...b, authorId: `author-${i % 5}` }));
    const nuke = countPlayerBuilds(fewAuthors, catalog, "v2")[0]!.goals.nuke!;
    expect(nuke).toMatchObject({ builds: 30, authors: 5, ready: false });
  });

  it("leaves out builds with few likes, and counts each author once", () => {
    const low = many(5, { likeCount: COMMUNITY_RULES.minLikes - 1 });
    expect(countPlayerBuilds(low, catalog, "v2")).toEqual([]);

    // One author floods with range builds; ten others use Intensify.
    const flood = Array.from({ length: 50 }, () => build(99, { range: true, likeCount: 50 }));
    const nuke = countPlayerBuilds([...flood, ...many(10)], catalog, "v2")[0]!.goals.nuke!;
    expect(nuke.authors).toBe(11);
    const stretch = nuke.mods.find((m) => m.id === "stretch")!.share;
    // 50 likes against ten builds of 5: half the weight, not 50 of 60 builds.
    expect(stretch).toBe(0.5);
  });

  it("weighs picked builds double and older game data less", () => {
    expect(buildWeight(build(1), "v2")).toBe(5);
    expect(buildWeight(build(1, { picked: true }), "v2")).toBe(10);
    expect(buildWeight(build(1, { gameDataVersion: "v1" }), "v2")).toBe(2.5);
    expect(buildWeight(build(1, { gameDataVersion: "v1" }), "v3")).toBe(1.25);
  });

  it("keeps Warframes and goals apart, and learns which stats each one pushes", () => {
    const result = countPlayerBuilds(
      [
        ...many(20, { warframeId: "saryn-prime", range: true }),
        ...many(20, { warframeId: "mesa-prime" }),
        ...many(3, { goal: "tank" }),
      ],
      catalog,
      "v2",
    );
    expect(result.map((w) => w.warframeId)).toEqual(["mesa-prime", "saryn-prime"]);
    const saryn = result.find((w) => w.warframeId === "saryn-prime")!;
    const mesa = result.find((w) => w.warframeId === "mesa-prime")!;
    expect(saryn.goals.nuke!.abilityStats.abilityRange).toBeGreaterThan(1.3);
    expect(saryn.goals.nuke!.abilityStats.abilityStrength).toBeLessThan(
      mesa.goals.nuke!.abilityStats.abilityStrength,
    );
    expect(saryn.goals.tank).toMatchObject({ authors: 3, ready: false });
  });

  it("skips builds the engine finds broken and Warframes it doesn't know", () => {
    const broken = many(20).map((b) => ({
      ...b,
      configuration: setMod(b.configuration, "mod-2", "no-such-mod", 0),
    }));
    expect(countPlayerBuilds(broken, catalog, "v2")).toEqual([]);
    const unknown = many(20).map((b) => ({ ...b, warframeId: "nobody" }));
    expect(countPlayerBuilds(unknown, catalog, "v2")).toEqual([]);
  });
});

describe("player targets", () => {
  const stats = (abilityRange: number) => ({
    builds: 25,
    authors: 12,
    likes: 100,
    ready: true,
    mods: [],
    arcanes: [],
    shards: [],
    abilityStats: {
      abilityStrength: 2,
      abilityDuration: 1.3,
      abilityEfficiency: 1.5,
      abilityRange,
    },
  });
  const abilityPoints = (r: ReturnType<typeof playerRule>) =>
    (["abilityStrength", "abilityDuration", "abilityEfficiency", "abilityRange"] as const).reduce(
      (sum, s) => sum + (r.measures[s]?.points ?? 0),
      0,
    );

  it("follows what players reach, keeping the same points in all", () => {
    const high = playerRule("nuke", stats(2.6));
    const low = playerRule("nuke", stats(0.8));
    expect(high.measures.abilityRange!.target).toBe(2.6);
    expect(low.measures.abilityRange!.target).toBe(0.8);
    expect(high.measures.abilityRange!.points).toBeGreaterThan(low.measures.abilityRange!.points);
    expect(abilityPoints(high)).toBeCloseTo(abilityPoints({ ...GOAL_RULES.nuke }), 6);
    expect(abilityPoints(low)).toBeCloseTo(abilityPoints({ ...GOAL_RULES.nuke }), 6);
    // Energy isn't an ability stat, so it stays this site's.
    expect(low.measures.energy).toEqual(GOAL_RULES.nuke.measures.energy);
  });
});
