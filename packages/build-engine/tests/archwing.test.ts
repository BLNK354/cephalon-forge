import { describe, expect, it } from "vitest";
import { archwingMods, archwings, manifest } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  archwingEffectiveHealth,
  calculateArchwingBuild,
  createArchwingConfiguration,
  makeArchwingBuilds,
  scoreArchwingGoals,
  type ArchwingCatalog,
} from "../src";

const catalog: ArchwingCatalog = {
  archwings: new Map(archwings.map((a) => [a.id, a])),
  archwingMods: new Map(archwingMods.map((m) => [m.id, m])),
};
const v = manifest.version;
const archwing = (id: string) => catalog.archwings.get(id)!;

function withMods(id: string, mods: [string, number][], reactor = true): BuildConfiguration {
  const base = createArchwingConfiguration(archwing(id));
  return {
    ...base,
    orokinReactor: reactor,
    slots: base.slots.map((s, i) =>
      mods[i] ? { ...s, modId: mods[i]![0], rank: mods[i]![1] } : s,
    ),
  };
}

const calc = (id: string, configuration: BuildConfiguration) =>
  calculateArchwingBuild({ archwingId: id, gameDataVersion: v, configuration }, catalog);

describe("Archwing calculation", () => {
  it("has 8 slots, a Reactor by default, and its rank 30 stats with no mods", () => {
    const r = calc("amesha", createArchwingConfiguration(archwing("amesha")));
    expect(r.valid).toBe(true);
    expect(r.slots).toHaveLength(8);
    expect(r.capacity.base).toBe(60);
    // Archwing page, Update 34: Amesha 900 Health, 420 Shields, 195 Armor, 270 Energy at max rank.
    expect(r.stats).toMatchObject({
      health: 900,
      shield: 420,
      armor: 195,
      energy: 270,
      abilityStrength: 1,
      abilityEfficiency: 1,
    });
  });

  it("multiplies the rank 30 values with mods (Update 34)", () => {
    const r = calc(
      "odonata",
      withMods("odonata", [
        ["enhanced-durability", 5],
        ["energy-inversion", 3],
        ["argon-plating", 5],
        ["auxiliary-power", 5],
        ["hyperion-thrusters", 10],
      ]),
    );
    expect(r.valid).toBe(true);
    const odonata = archwing("odonata");
    expect(r.stats.health).toBe(odonata.rank30Stats.health * 2);
    expect(r.stats.shield).toBe(odonata.rank30Stats.shield * 2);
    expect(r.stats.armor).toBe(odonata.baseStats.armor * 2);
    expect(r.stats.energy).toBe(odonata.rank30Stats.energy * 2);
    expect(r.stats.flightSpeed).toBeCloseTo(odonata.baseStats.sprintSpeed * 1.275);
  });

  it("adds ability mods like a Warframe's, with Efficiency capped at 175%", () => {
    const r = calc(
      "itzal",
      withMods("itzal", [
        ["primed-morphic-transformer", 10],
        ["system-reroute", 10],
        ["energy-amplifier", 5],
        ["efficient-transferral", 3],
      ]),
    );
    expect(r.stats).toMatchObject({
      abilityStrength: 1.55,
      abilityEfficiency: 1.55,
      abilityRange: 1.6,
      abilityDuration: 1.3,
      energyCostMultiplier: 0.45,
    });
  });

  it("rejects augments for other Archwings, mod variants together and Umbra Forma", () => {
    const base = withMods("amesha", [
      ["energy-field", 3],
      ["morphic-transformer", 3],
      ["primed-morphic-transformer", 10],
    ]);
    const r = calc("amesha", {
      ...base,
      slots: base.slots.map((s, i) => (i === 7 ? { ...s, polarityOverride: "umbra" } : s)),
    });
    expect(r.errors.map((e) => e.code).sort()).toEqual([
      "DUPLICATE_MOD",
      "INVALID_POLARITY",
      "WRONG_ARCHWING",
    ]);
    expect(calc("odonata-prime", withMods("odonata-prime", [["energy-field", 3]])).valid).toBe(
      true,
    );
  });

  it("halves capacity without a Reactor and leaves augments uncounted", () => {
    const r = calc(
      "elytron",
      withMods(
        "elytron",
        [
          ["hyperion-thrusters", 10],
          ["system-reroute", 10],
          ["primed-morphic-transformer", 10],
        ],
        false,
      ),
    );
    expect(r.capacity.base).toBe(30);
    expect(r.errors.map((e) => e.code)).toContain("CAPACITY_EXCEEDED");
    const aug = calc("elytron", withMods("elytron", [["afterburner", 3]]));
    expect(aug.valid).toBe(true);
    expect(aug.warnings.map((w) => w.code)).toEqual(["EFFECTS_NOT_CALCULATED"]);
  });
});

describe("Archwing build maker", () => {
  const input = (id: string) => ({
    archwingId: id,
    gameDataVersion: v,
    configuration: createArchwingConfiguration(archwing(id)),
  });

  it("makes valid builds for every goal within the Forma limit", () => {
    for (const a of archwings) {
      for (const goal of ["survival", "abilities", "speed"] as const) {
        const made = makeArchwingBuilds(input(a.id), catalog, goal, { maxForma: 3 });
        expect(made.length, `${a.id} ${goal}`).toBeGreaterThan(0);
        for (const m of made) {
          const r = calc(a.id, m.configuration);
          expect(r.valid, `${a.id} ${goal}`).toBe(true);
          expect(r.forma.total).toBeLessThanOrEqual(3);
        }
        // With the Forma limit every slot is used; with less, capacity may run out first.
        expect(made[0]!.configuration.slots.filter((s) => s.modId)).toHaveLength(8);
      }
    }
  });

  it("picks the mods each goal's numbers reward", () => {
    const ids = (goal: "survival" | "abilities" | "speed") =>
      makeArchwingBuilds(input("odonata"), catalog, goal, {
        maxForma: 4,
      })[0]!.configuration.slots.map((s) => s.modId);
    expect(ids("survival")).toEqual(
      expect.arrayContaining(["enhanced-durability", "energy-inversion", "argon-plating"]),
    );
    expect(ids("abilities")).toEqual(
      expect.arrayContaining(["primed-morphic-transformer", "system-reroute", "energy-amplifier"]),
    );
    expect(ids("speed")).toContain("hyperion-thrusters");
  });

  it("scores survival from effective health", () => {
    const bare = calc("amesha", createArchwingConfiguration(archwing("amesha")));
    const tough = calc(
      "amesha",
      withMods("amesha", [
        ["enhanced-durability", 5],
        ["energy-inversion", 3],
        ["argon-plating", 5],
      ]),
    );
    expect(archwingEffectiveHealth(tough.stats)).toBeGreaterThan(
      2 * archwingEffectiveHealth(bare.stats),
    );
    const scores = (r: typeof bare) =>
      Object.fromEntries(
        scoreArchwingGoals(r, archwing("amesha")).scores.map((s) => [s.goal, s.score]),
      );
    expect(scores(bare)).toEqual({ survival: 0, abilities: 0, speed: 0 });
    expect(scores(tough).survival).toBeGreaterThan(60);
  });
});
