import { describe, expect, it } from "vitest";
import { manifest, necramechMods, necramechs } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  archwingEffectiveHealth,
  calculateNecramechBuild,
  createNecramechConfiguration,
  makeNecramechBuilds,
  NECRAMECH_GOALS,
  scoreNecramechGoals,
  type NecramechCatalog,
} from "../src";

const catalog: NecramechCatalog = {
  necramechs: new Map(necramechs.map((n) => [n.id, n])),
  necramechMods: new Map(necramechMods.map((m) => [m.id, m])),
};
const v = manifest.version;
const mech = (id: string) => catalog.necramechs.get(id)!;

function withMods(id: string, mods: [string, number][], reactor = true): BuildConfiguration {
  const base = createNecramechConfiguration(mech(id));
  return {
    ...base,
    orokinReactor: reactor,
    slots: base.slots.map((s, i) =>
      mods[i] ? { ...s, modId: mods[i]![0], rank: mods[i]![1] } : s,
    ),
  };
}

const calc = (id: string, configuration: BuildConfiguration) =>
  calculateNecramechBuild({ necramechId: id, gameDataVersion: v, configuration }, catalog);

describe("Necramech calculation", () => {
  it("has 12 slots, 80 capacity with a Reactor at rank 40, and its max rank stats", () => {
    const r = calc("bonewidow", createNecramechConfiguration(mech("bonewidow")));
    expect(r.valid).toBe(true);
    expect(r.equipment).toBe("necramech");
    expect(r.slots).toHaveLength(12);
    expect(r.capacity.base).toBe(80);
    // Necramech page, Update 34: Bonewidow 2880 Health, 630 Shields, 480 Armor, 225 Energy.
    expect(r.stats).toMatchObject({ health: 2880, shield: 630, armor: 480, energy: 225 });
    expect(r.stats.speed).toBe(1.1);
    expect(r.statLines.find((l) => l.statId === "speed")?.label).toBe("Sprint Speed");
    expect(r.slots.slice(0, 3).map((s) => s.defaultPolarity)).toEqual([
      "vazarin",
      "vazarin",
      "madurai",
    ]);
  });

  it("multiplies the max rank values with mods and adds ability mods", () => {
    const r = calc(
      "voidrig",
      withMods("voidrig", [
        ["necramech-vitality", 5],
        ["necramech-steel-fiber", 5],
        ["necramech-redirection", 10],
        ["necramech-flow", 5],
        ["necramech-intensify", 5],
        ["necramech-streamline", 5],
      ]),
    );
    expect(r.valid).toBe(true);
    // Each is +100% at max rank (Update 34 notes); Intensify and Streamline +30%.
    expect(r.stats).toMatchObject({
      health: 4800,
      armor: 770,
      shield: 2100,
      energy: 450,
      abilityStrength: 1.3,
      abilityEfficiency: 1.3,
    });
    expect(r.stats.energyCostMultiplier).toBeCloseTo(0.7);
  });

  it("halves capacity without a Reactor and leaves conditional effects uncounted", () => {
    const r = calc(
      "bonewidow",
      withMods(
        "bonewidow",
        [
          ["necramech-repair", 3],
          ["necramech-rage", 5],
        ],
        false,
      ),
    );
    expect(r.capacity.base).toBe(40);
    expect(r.coverage.filter((c) => c.implementation === "not_implemented")).toHaveLength(2);
    expect(r.warnings.map((w) => w.code)).toContain("EFFECTS_NOT_CALCULATED");
  });

  it("rejects Archwing mods, arcanes and unknown Necramechs", () => {
    const r = calc("voidrig", withMods("voidrig", [["enhanced-durability", 5]]));
    expect(r.errors.map((e) => e.code)).toContain("UNKNOWN_MOD");
    const arcane = calc("voidrig", {
      ...createNecramechConfiguration(mech("voidrig")),
      arcanes: [{ slotId: "arcane-1", arcaneId: "arcane-grace", rank: 5 }],
    });
    expect(arcane.errors.map((e) => e.message)).toContain("Necramechs can't equip arcanes.");
    expect(calc("nope", createNecramechConfiguration(mech("voidrig"))).errors[0]?.code).toBe(
      "UNKNOWN_NECRAMECH",
    );
  });
});

describe("Necramech build maker", () => {
  const input = (id: string) => ({
    necramechId: id,
    gameDataVersion: v,
    configuration: createNecramechConfiguration(mech(id)),
  });

  it("has survival and abilities goals, and makes valid builds for each", () => {
    expect(Object.keys(NECRAMECH_GOALS)).toEqual(["survival", "abilities"]);
    for (const goal of ["survival", "abilities"] as const) {
      const made = makeNecramechBuilds(input("bonewidow"), catalog, goal, { maxForma: 4 });
      expect(made.length, goal).toBeGreaterThan(0);
      for (const m of made) {
        const r = calc("bonewidow", m.configuration);
        expect(r.valid, goal).toBe(true);
        expect(r.forma.total).toBeLessThanOrEqual(4);
      }
    }
  });

  it("picks the mods each goal's numbers reward", () => {
    const [survival] = makeNecramechBuilds(input("voidrig"), catalog, "survival", {
      maxForma: 4,
    });
    const ids = survival!.configuration.slots.map((s) => s.modId);
    expect(ids).toEqual(
      expect.arrayContaining([
        "necramech-vitality",
        "necramech-steel-fiber",
        "necramech-redirection",
      ]),
    );
    expect(survival!.score).toBe(100);
    const [abilities] = makeNecramechBuilds(input("voidrig"), catalog, "abilities", {
      maxForma: 4,
    });
    expect(abilities!.configuration.slots.map((s) => s.modId)).toEqual(
      expect.arrayContaining([
        "necramech-intensify",
        "necramech-streamline",
        "necramech-stretch",
        "necramech-continuity",
      ]),
    );
    expect(abilities!.score).toBe(100);
  });

  it("scores survival from effective health", () => {
    const r = calc("bonewidow", withMods("bonewidow", [["necramech-vitality", 5]]));
    const survival = scoreNecramechGoals(r, mech("bonewidow")).scores.find(
      (s) => s.goal === "survival",
    )!;
    const bare = archwingEffectiveHealth({ health: 2880, shield: 630, armor: 480 });
    const amount = archwingEffectiveHealth(r.stats) / bare;
    expect(survival.parts[0]!.amount).toBeCloseTo(amount);
    expect(survival.notSeen).toContain("Necramech Intrinsics");
  });
});
