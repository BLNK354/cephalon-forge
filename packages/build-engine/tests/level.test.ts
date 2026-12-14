import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import {
  calculateBuild,
  createConfiguration,
  setMod,
  survivableLevel,
  type EngineCatalog,
} from "../src";

const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

function level(warframeId: string, modIds: string[] = []) {
  const warframe = catalog.warframes.get(warframeId)!;
  let c = createConfiguration(warframe);
  modIds.forEach((id, i) => {
    c = setMod(c, `mod-${i + 1}`, id, catalog.mods.get(id)!.maxRank);
  });
  const result = calculateBuild({ warframeId, gameDataVersion: "v1", configuration: c }, catalog);
  return survivableLevel(warframe, result);
}

describe("the highest level a build survives", () => {
  it("matches a worked example", () => {
    // Excalibur: 370 Health behind 240 Armor (370 × 1.8 = 666) and 370 Shields (× 2 = 740).
    // 1406 over 30 hits is 46.9 a hit: 8 × 5.86, reached 41.6 levels above the enemy's base of 8.
    expect(level("excalibur")).toEqual({
      level: 49,
      health: 370,
      shields: 370,
      armor: 240,
      hitDamage: 46,
    });
  });

  it("uses the rank 30 values of Warframes that gain other amounts", () => {
    expect(level("kullervo")).toMatchObject({ health: 1205, shields: 0, armor: 650 });
    expect(level("hildryn")).toMatchObject({ health: 280, shields: 1780, armor: 315 });
    expect(level("nidus-prime")).toMatchObject({ health: 925, shields: 0, armor: 525 });
    expect(level("inaros-prime")).toMatchObject({ health: 2415, shields: 0, armor: 240 });
  });

  it("names families that exist in the game data", () => {
    const families = new Set(warframes.map((w) => w.familyId));
    for (const id of ["dante", "grendel", "lavos", "nezha", "valkyr", "xaku"]) {
      expect(families).toContain(id);
    }
  });

  it("goes up with what keeps a build alive, and only that", () => {
    const bare = level("gauss-prime").level;
    const vitality = level("gauss-prime", ["vitality"]);
    expect(vitality.health).toBe(740);
    expect(vitality.level).toBeGreaterThan(bare);
    expect(level("gauss-prime", ["vitality", "steel-fiber"]).level).toBeGreaterThan(vitality.level);
    expect(level("gauss-prime", ["intensify"]).level).toBe(bare);
  });
});
