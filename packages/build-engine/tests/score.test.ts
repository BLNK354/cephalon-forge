import { describe, expect, it } from "vitest";
import { BUILD_GOALS, type BuildConfiguration } from "@cephalon-forge/shared";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import {
  calculateBuild,
  createConfiguration,
  GOAL_RULES,
  scoreBuild,
  scoreGoals,
  setMod,
  setShard,
  type EngineCatalog,
} from "../src";

const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

function build(modIds: string[], change = (c: BuildConfiguration) => c) {
  let c = createConfiguration(catalog.warframes.get("saryn-prime")!);
  modIds.forEach((id, i) => {
    const mod = catalog.mods.get(id);
    if (!mod) throw new Error(`no mod ${id}`);
    c = setMod(c, `mod-${i + 1}`, id, mod.maxRank);
  });
  return calculateBuild(
    { warframeId: "saryn-prime", gameDataVersion: "v1", configuration: change(c) },
    catalog,
  );
}

const part = (s: ReturnType<typeof scoreBuild>, id: string) =>
  s.parts.find((p) => p.measure === id)!;

describe("goal scores", () => {
  it("has rules worth exactly 100 points for every goal", () => {
    expect(Object.keys(GOAL_RULES).sort()).toEqual(Object.keys(BUILD_GOALS).sort());
    for (const { measures } of Object.values(GOAL_RULES)) {
      expect(Object.values(measures).reduce((sum, m) => sum + m.points, 0)).toBe(100);
    }
  });

  it("gives points in proportion, up to the target", () => {
    // 130% Strength is 0.9 of the 1.6 between 40% and the 200% target: 19.7 of 35 points.
    const nuke = scoreBuild(build(["intensify"]), "nuke");
    expect(part(nuke, "abilityStrength")).toMatchObject({ points: 20, maxPoints: 35, amount: 1.3 });
    expect(nuke.score).toBe(nuke.parts.reduce((sum, p) => sum + p.points, 0));
    // Vitality, Redirection and Steel Fiber pass the target, which earns no more than all.
    const tank = scoreBuild(build(["vitality", "redirection", "steel-fiber"]), "tank");
    expect(part(tank, "toughness").amount).toBeGreaterThan(2);
    expect(part(tank, "toughness").points).toBe(50);
  });

  it("takes points away for a stat the build gives up, but never below zero", () => {
    const narrow = part(
      scoreBuild(build(["overextended", "narrow-minded"]), "nuke"),
      "abilityRange",
    );
    const none = part(scoreBuild(build(["narrow-minded"]), "nuke"), "abilityRange");
    expect(none.points).toBe(0);
    expect(narrow.points).toBeGreaterThan(none.points);
  });

  it("prefers builds made for the goal", () => {
    const tank = build(["vitality", "redirection", "steel-fiber"]);
    const nuke = build(["intensify", "stretch", "overextended", "transient-fortitude"]);
    expect(scoreBuild(tank, "tank").score).toBeGreaterThan(scoreBuild(nuke, "tank").score);
    expect(scoreBuild(nuke, "nuke").score).toBeGreaterThan(scoreBuild(tank, "nuke").score);
  });

  it("counts flat amounts against a typical base value", () => {
    const shard = [...catalog.shards.values()].find((s) =>
      s.effects.some((e) => e.text === "+150 Health"),
    )!;
    const effectId = shard.effects.find((e) => e.text === "+150 Health")!.id;
    const result = build([], (c) => setShard(c, "shard-1", { shardId: shard.id, effectId }));
    expect(part(scoreBuild(result, "tank"), "toughness").amount).toBe(0.5);
  });

  it("knows what an empty build scores", () => {
    for (const s of scoreGoals(build([])).scores) expect(s.score).toBe(s.emptyScore);
  });

  it("says how many effects no score includes", () => {
    expect(scoreGoals(build(["intensify"])).uncounted).toBe(0);
    expect(scoreGoals(build(["adaptation"])).uncounted).toBeGreaterThan(0);
  });
});
