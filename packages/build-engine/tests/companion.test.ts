import { describe, expect, it } from "vitest";
import {
  companionMods,
  companionParts,
  companions,
  weaponArcanes,
  weaponParts,
  weaponMods,
  weapons,
} from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateCompanionBuild,
  calculateWeaponBuild,
  createCompanionConfiguration,
  createWeaponConfiguration,
  makeWeaponBuilds,
  weaponSlotLayout,
  type CompanionCatalog,
  type WeaponCatalog,
} from "../src";

const catalog: CompanionCatalog = {
  companions: new Map(companions.map((c) => [c.id, c])),
  companionMods: new Map(companionMods.map((m) => [m.id, m])),
  companionParts: new Map(companionParts.map((p) => [p.id, p])),
};
const weaponCatalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
  weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
};

/** Mods in slots mod-1, mod-2… at max rank unless given; null leaves a slot empty. */
function build(
  companionId: string,
  mods: (string | [string, number] | null)[],
  extra: Partial<BuildConfiguration> = {},
) {
  const config = createCompanionConfiguration(
    catalog.companions.get(companionId)!,
    catalog.companionParts.values(),
  );
  mods.forEach((entry, i) => {
    if (!entry) return;
    const [modId, rank] = typeof entry === "string" ? [entry, undefined] : entry;
    const slot = config.slots[i]!;
    slot.modId = modId;
    slot.rank = rank ?? catalog.companionMods.get(modId)!.maxRank;
  });
  return calculateCompanionBuild(
    { companionId, gameDataVersion: "test", configuration: { ...config, ...extra } },
    catalog,
  );
}

describe("companions", () => {
  it("has 10 slots and 30 capacity, 60 with a Reactor", () => {
    const r = build("helios-prime", []);
    expect(r.slots).toHaveLength(10);
    expect(r.capacity).toMatchObject({ base: 30, used: 0 });
    expect(build("helios-prime", [], { orokinReactor: true }).capacity.base).toBe(60);
    expect(r.valid).toBe(true);
  });

  it("grows sentinel stats 3.5× by rank 30 and keeps beast stats as they are", () => {
    // Sentinel page "Max Stats": Helios Prime 2450 Health, 1050 Shields, 350 Armor.
    expect(build("helios-prime", []).stats).toEqual({ health: 2450, shield: 1050, armor: 350 });
    const smeeta = catalog.companions.get("smeeta-kavat")!;
    expect(build("smeeta-kavat", []).stats).toEqual({
      health: smeeta.stats.health,
      shield: smeeta.stats.shield,
      armor: smeeta.stats.armor,
    });
  });

  it("adds health, shield and armour mods", () => {
    // Slot 4 is Helios Prime's Vazarin slot: Enhanced Vitality (2 + 10) halves to 6.
    const r = build("helios-prime", [null, null, null, "enhanced-vitality"]);
    expect(r.stats.health).toBe(2450 * 3.5);
    expect(r.slots[3]).toMatchObject({ drain: 6, relation: "match" });
    const tank = build("smeeta-kavat", ["calculated-redirection", "metal-fiber"]);
    expect(tank.statLines.find((l) => l.statId === "shield")?.bonus).toBe(2.5);
    expect(tank.statLines.find((l) => l.statId === "armor")?.bonus).toBe(2.5);
  });

  it("doesn't count Link mods, and says why", () => {
    const r = build("smeeta-kavat", ["link-vitality"]);
    expect(r.valid).toBe(true);
    expect(r.stats.health).toBe(catalog.companions.get("smeeta-kavat")!.stats.health);
    expect(r.coverage.find((c) => c.sourceId === "link-vitality")?.reason).toMatch(/Warframe/);
    expect(r.rules.map((x) => x.ruleId)).toContain("link-mods");
  });

  it("lists precepts in slot priority order", () => {
    const r = build("helios-prime", ["investigator", null, "vacuum", null, "regen"]);
    expect(r.precepts.map((p) => [p.modId, p.priority])).toEqual([
      ["investigator", 1],
      ["vacuum", 3],
      ["regen", 5],
    ]);
  });

  it("rejects mods for other companions, clashing mods and Umbra Forma", () => {
    expect(build("helios-prime", ["charm"]).errors[0]?.code).toBe("WRONG_COMPANION");
    expect(build("smeeta-kavat", ["link-vitality", "enhanced-vitality"]).errors[0]?.code).toBe(
      "DUPLICATE_MOD",
    );
    expect(build("helios-prime", ["regen", "primed-regen"]).errors[0]?.code).toBe("DUPLICATE_MOD");
    const config = createCompanionConfiguration(catalog.companions.get("helios-prime")!);
    config.slots[0]!.polarityOverride = "umbra";
    const r = calculateCompanionBuild(
      { companionId: "helios-prime", gameDataVersion: "test", configuration: config },
      catalog,
    );
    expect(r.errors[0]?.code).toBe("INVALID_POLARITY");
  });

  it("flags too much drain", () => {
    const r = build("helios-prime", [
      "primed-regen",
      "calculated-redirection",
      "metal-fiber",
      "enhanced-vitality",
      "investigator",
    ]);
    expect(r.capacity.used).toBeGreaterThan(30);
    expect(r.errors.map((e) => e.code)).toContain("CAPACITY_EXCEEDED");
  });
});

describe("companion weapons", () => {
  const w = (id: string) => weaponCatalog.weapons.get(id)!;

  it("gives robotic weapons 8 mod slots, no Exilus, stance or arcane slot", () => {
    for (const id of ["laser-rifle", "deconstructor-prime", "burst-laser"]) {
      expect(
        weaponSlotLayout(w(id)).map((s) => s.kind),
        id,
      ).toEqual(Array(8).fill("normal"));
      expect(createWeaponConfiguration(w(id)).arcanes, id).toEqual([]);
    }
  });

  it("gives beast claws a posture slot and a built-in Catalyst", () => {
    const claws = w("smeeta-claws");
    expect(weaponSlotLayout(claws).map((s) => s.kind)).toEqual([
      "stance",
      ...Array(8).fill("normal"),
    ]);
    const config = createWeaponConfiguration(claws);
    config.orokinReactor = false;
    config.slots[0]!.modId = "assassin-posture";
    config.slots[0]!.rank = 0;
    const r = calculateWeaponBuild(
      { weaponId: claws.id, gameDataVersion: "test", configuration: config },
      weaponCatalog,
    );
    expect(r.errors).toEqual([]);
    expect(r.capacity.base).toBe(60);
    expect(r.capacity.stanceBonus).toBeGreaterThan(0);
  });

  it("refuses arcanes on companion weapons", () => {
    const config = createWeaponConfiguration(w("laser-rifle"));
    config.arcanes = [{ slotId: "arcane-1", arcaneId: "primary-merciless", rank: 5 }];
    const r = calculateWeaponBuild(
      { weaponId: "laser-rifle", gameDataVersion: "test", configuration: config },
      weaponCatalog,
    );
    expect(r.errors[0]?.code).toBe("INVALID_SLOT");
  });

  it("makes builds for companion weapons without arcanes or Exilus mods", () => {
    for (const id of ["laser-rifle", "deconstructor-prime", "smeeta-claws", "akaten", "vulcax"]) {
      const configuration = { ...createWeaponConfiguration(w(id)), orokinReactor: true };
      const [made] = makeWeaponBuilds(
        { weaponId: id, gameDataVersion: "test", configuration },
        weaponCatalog,
        "burst",
        { maxForma: 2, arcanes: true },
      );
      expect(made, id).toBeDefined();
      const r = calculateWeaponBuild(
        { weaponId: id, gameDataVersion: "test", configuration: made!.configuration },
        weaponCatalog,
      );
      expect(r.errors, id).toEqual([]);
      expect(made!.configuration.arcanes, id).toEqual([]);
      expect(made!.configuration.slots.filter((s) => s.modId).length, id).toBeGreaterThan(4);
    }
  });
});

describe("MOAs and Hounds", () => {
  const parts = (p: Record<string, string>, gilded = true) => ({ modular: { gilded, ...p } });

  it("starts gilded with the first part of each kind", () => {
    const config = createCompanionConfiguration(
      catalog.companions.get("para-moa")!,
      catalog.companionParts.values(),
    );
    expect(config.modular).toEqual({
      gilded: true,
      core: "alcrom-core",
      gyro: "aegron-gyro",
      bracket: "drimper-bracket",
    });
    expect(build("bhaira-hound", []).valid).toBe(true);
  });

  it("adds a MOA's Core and Gyro bonuses to its base 350, doubled when gilded", () => {
    // The MOA page's highest health (473) and lowest shields (315).
    const best = build(
      "para-moa",
      [],
      parts({ core: "lehan-core", gyro: "atheca-gyro", bracket: "drimper-bracket" }),
    );
    expect(best.stats.health).toBe(472.5);
    const low = build(
      "para-moa",
      [],
      parts({ core: "lehan-core", gyro: "tyli-gyro", bracket: "drimper-bracket" }),
    );
    expect(low.stats.shield).toBe(315);
    const ungilded = build(
      "para-moa",
      [],
      parts({ core: "lehan-core", gyro: "atheca-gyro", bracket: "drimper-bracket" }, false),
    );
    expect(ungilded.stats.health).toBe(411.25);
    expect(ungilded.statLines[0]).toMatchObject({ base: 350, partBonus: 0.175 });
  });

  it("adds part bonuses to mod bonuses", () => {
    const r = build(
      "para-moa",
      ["enhanced-vitality"],
      parts({ core: "lehan-core", gyro: "atheca-gyro", bracket: "drimper-bracket" }),
    );
    const line = r.statLines.find((l) => l.statId === "health")!;
    expect(line.value).toBe(Math.round(350 * (1 + 0.35 + line.bonus) * 10000) / 10000);
    expect(line.bonus).toBeGreaterThan(2);
  });

  it("takes a Hound's base stats from its Core and doubles its Bracket", () => {
    const r = build(
      "hec-hound",
      [],
      parts({ core: "raiju-core", bracket: "urga-bracket", stabilizer: "wanz-stabilizer" }),
    );
    expect(r.stats).toEqual({ health: 585, shield: 315, armor: 420 });
  });

  it("adds the Bracket's or Stabilizer's polarity after the four Penjaga slots", () => {
    const moa = build(
      "para-moa",
      [],
      parts({ core: "drex-core", gyro: "trux-gyro", bracket: "tian-bracket" }),
    );
    expect(moa.slots.map((s) => s.polarity).slice(0, 6)).toEqual([
      "penjaga",
      "penjaga",
      "penjaga",
      "penjaga",
      "vazarin",
      null,
    ]);
    const hound = build(
      "hec-hound",
      [],
      parts({ core: "adlet-core", bracket: "cela-bracket", stabilizer: "hinta-stabilizer" }),
    );
    expect(hound.slots[4]!.polarity).toBe("madurai");
  });

  it("rejects missing, wrong and unknown parts", () => {
    const codes = (r: ReturnType<typeof build>) => r.errors.map((e) => e.code);
    expect(
      codes(build("para-moa", [], parts({ core: "drex-core", bracket: "tian-bracket" }))),
    ).toEqual(["MISSING_PART"]);
    expect(
      codes(
        build(
          "para-moa",
          [],
          parts({ core: "garmr-core", gyro: "trux-gyro", bracket: "tian-bracket" }),
        ),
      ),
    ).toEqual(["WRONG_PART"]);
    expect(
      codes(
        build(
          "hec-hound",
          [],
          parts({
            core: "adlet-core",
            gyro: "trux-gyro",
            bracket: "cela-bracket",
            stabilizer: "frak-stabilizer",
          }),
        ),
      ),
    ).toEqual(["WRONG_PART"]);
    expect(codes(build("helios-prime", [], parts({})))).toEqual(["NOT_MODULAR"]);
    expect(
      codes(
        build("para-moa", [], parts({ core: "nope", gyro: "trux-gyro", bracket: "tian-bracket" })),
      ),
    ).toEqual(["UNKNOWN_PART"]);
  });

  it("allows Forma only once gilded", () => {
    const config = createCompanionConfiguration(
      catalog.companions.get("para-moa")!,
      catalog.companionParts.values(),
    );
    config.slots[5]!.polarityOverride = "madurai";
    const run = (gilded: boolean) =>
      calculateCompanionBuild(
        {
          companionId: "para-moa",
          gameDataVersion: "test",
          configuration: { ...config, modular: { ...config.modular!, gilded } },
        },
        catalog,
      );
    expect(run(true).valid).toBe(true);
    expect(run(false).errors.map((e) => e.code)).toEqual(["NOT_GILDED"]);
  });

  it("limits MOA precepts to 2 and Hound precepts to one of each kind", () => {
    const moa = build("para-moa", ["whiplash-mine", "anti-grav-grenade", "stasis-field"]);
    expect(moa.errors.map((e) => [e.code, e.slotId])).toEqual([["PRECEPT_LIMIT", "mod-3"]]);
    const hound = build("hec-hound", [
      "null-audit",
      "reflex-denial",
      "aerial-prospectus",
      "repo-audit",
    ]);
    // The wiki lists each Hound group's precepts as incompatible with each other.
    expect(hound.errors.map((e) => [e.code, e.slotId])).toEqual([["DUPLICATE_MOD", "mod-4"]]);
    expect(hound.precepts.map((p) => p.modId)).toEqual([
      "null-audit",
      "reflex-denial",
      "aerial-prospectus",
    ]);
  });

  it("keeps MOA precepts off Hounds and sentinels", () => {
    expect(build("hec-hound", ["whiplash-mine"]).errors[0]?.code).toBe("WRONG_COMPANION");
    expect(build("helios-prime", ["null-audit"]).errors[0]?.code).toBe("WRONG_COMPANION");
    expect(build("para-moa", ["vacuum", "link-vitality"]).valid).toBe(true);
  });
});
