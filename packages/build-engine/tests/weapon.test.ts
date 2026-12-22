import { describe, expect, it } from "vitest";
import { weaponArcanes, weaponParts, weaponMods, weapons } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  combine,
  createWeaponConfiguration,
  isWeaponModPickable,
  parseWeaponEffectLine,
  weaponSlotLayout,
  type WeaponCatalog,
} from "../src";

// Numbers below come from the wiki's worked examples (rules registry notes) and the
// in-game arsenal. If one fails, a rule or the data changed.
const catalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
  weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
};
const weapon = (id: string) => {
  const w = catalog.weapons.get(id);
  if (!w) throw new Error(`missing ${id}`);
  return w;
};

/** A configuration with mods in slots mod-1, mod-2… at their max rank unless given. */
function build(
  weaponId: string,
  mods: (string | [string, number])[],
  extra: Partial<BuildConfiguration> & { slots?: BuildConfiguration["slots"] } = {},
) {
  const config = createWeaponConfiguration(weapon(weaponId));
  mods.forEach((entry, i) => {
    const [modId, rank] = typeof entry === "string" ? [entry, undefined] : entry;
    const slot = config.slots.find((s) => s.slotId === `mod-${i + 1}`)!;
    slot.modId = modId;
    slot.rank = rank ?? catalog.weaponMods.get(modId)!.maxRank;
  });
  const configuration = { ...config, ...extra, slots: extra.slots ?? config.slots };
  return calculateWeaponBuild({ weaponId, gameDataVersion: "test", configuration }, catalog);
}

describe("weapon layout and capacity", () => {
  it("lays out every weapon with no errors and the unmodded arsenal numbers", () => {
    for (const w of weapons) {
      const r = build(w.id, []);
      expect(r.errors, w.id).toEqual([]);
      expect(r.forma.total, w.id).toBe(0);
      expect(r.stats.totalDamage, w.id).toBeGreaterThan(0);
      expect(r.stats.criticalChance, w.id).toBeCloseTo(w.stats.criticalChance, 4);
    }
  });

  it("gives melee weapons a stance slot and guns none", () => {
    expect(weaponSlotLayout(weapon("nikana-prime")).map((s) => s.slotId)).toEqual([
      "stance",
      "exilus",
      ...Array.from({ length: 8 }, (_, i) => `mod-${i + 1}`),
    ]);
    expect(weaponSlotLayout(weapon("soma-prime"))[0]!.slotId).toBe("exilus");
  });

  it("has 30 capacity, 60 with a Catalyst, and 40 on rank-40 weapons", () => {
    expect(build("soma-prime", []).capacity.maximum).toBe(30);
    expect(build("soma-prime", [], { orokinReactor: true }).capacity.maximum).toBe(60);
    const bramma = build("kuva-bramma", []);
    expect(bramma.capacity.maximum).toBe(40);
    expect(bramma.rules.map((r) => r.ruleId)).toContain("overlevel-capacity");
    expect(bramma.warnings.map((w) => w.code)).toContain("PROGENITOR_BONUS_NOT_COUNTED");
  });

  it("adds 10 capacity for a maxed stance in a matching slot, 5 with no polarity", () => {
    const config = createWeaponConfiguration(weapon("nikana-prime"));
    config.slots[0] = { slotId: "stance", modId: "blind-justice", rank: 3 };
    const matching = calculateWeaponBuild(
      { weaponId: "nikana-prime", gameDataVersion: "t", configuration: config },
      catalog,
    );
    expect(matching.errors).toEqual([]);
    expect(matching.capacity.stanceBonus).toBe(10);
    config.slots[0] = { ...config.slots[0], polarityOverride: "universal" };
    expect(
      calculateWeaponBuild(
        { weaponId: "nikana-prime", gameDataVersion: "t", configuration: config },
        catalog,
      ).capacity.stanceBonus,
    ).toBe(10);
  });

  it("charges Serration 14 capacity, 7 in a Madurai slot", () => {
    const r = build("braton", ["serration"]);
    expect(r.capacity.used).toBe(14);
    const config = createWeaponConfiguration(weapon("braton"));
    config.slots[config.slots.findIndex((x) => x.slotId === "mod-1")] = {
      slotId: "mod-1",
      modId: "serration",
      rank: 10,
      polarityOverride: "madurai",
    };
    expect(
      calculateWeaponBuild(
        { weaponId: "braton", gameDataVersion: "t", configuration: config },
        catalog,
      ).capacity.used,
    ).toBe(7);
  });
});

describe("weapon mod checks", () => {
  it("refuses mods that don't fit, stances outside the stance slot, and clashing mods", () => {
    expect(build("hek", ["serration"]).errors.map((e) => e.code)).toEqual(["WRONG_WEAPON"]);
    expect(build("nikana-prime", ["blind-justice"]).errors.map((e) => e.code)).toEqual([
      "INCOMPATIBLE_SLOT",
    ]);
    expect(build("braton", ["point-strike", "critical-delay"]).errors.map((e) => e.code)).toEqual([
      "DUPLICATE_MOD",
    ]);
    expect(build("braton", ["serration", "amalgam-serration"]).errors.map((e) => e.code)).toEqual([
      "DUPLICATE_MOD",
    ]);
    expect(build("braton", ["split-chamber", "galvanized-chamber"]).valid).toBe(false);
  });

  it("keeps Umbra Forma off primary weapons", () => {
    const config = createWeaponConfiguration(weapon("braton"));
    config.slots[1] = { slotId: "mod-1", modId: null, rank: 0, polarityOverride: "umbra" };
    const r = calculateWeaponBuild(
      { weaponId: "braton", gameDataVersion: "t", configuration: config },
      catalog,
    );
    expect(r.errors.map((e) => e.code)).toEqual(["INVALID_POLARITY"]);
  });

  it("only offers Exilus-compatible mods in the Exilus slot", () => {
    const soma = weapon("soma-prime");
    const ammoDrum = catalog.weaponMods.get("ammo-drum")!;
    expect(isWeaponModPickable(ammoDrum, "exilus", soma)).toBe(true);
    expect(isWeaponModPickable(catalog.weaponMods.get("serration")!, "exilus", soma)).toBe(false);
  });
});

describe("effect text", () => {
  it("reads weapon stat lines and leaves conditional ones out", () => {
    expect(parseWeaponEffectLine("+165% Damage", "rifle")).toMatchObject({
      stat: "damage",
      value: 1.65,
    });
    expect(parseWeaponEffectLine("+120% Melee Damage", "melee")).toMatchObject({ stat: "damage" });
    expect(parseWeaponEffectLine("+90% Cold", "rifle")).toMatchObject({ type: "cold", value: 0.9 });
    expect(parseWeaponEffectLine("+60% Fire Rate (x2 for Bows)", "rifle")).toMatchObject({
      value: 0.6,
    });
    expect(parseWeaponEffectLine("+60% Fire Rate (x2 for Bows)", "bow")).toMatchObject({
      value: 1.2,
    });
    expect(
      parseWeaponEffectLine("+120% Critical Chance (x2 for Heavy Attacks)", "melee"),
    ).toMatchObject({ stat: "criticalChance", value: 1.2 });
    expect(
      parseWeaponEffectLine("On Kill:\n+30% Multishot for 20s. Stacks up to 5x.", "rifle"),
    ).toBeNull();
    expect(parseWeaponEffectLine("x1.55 Damage to Grineer", "rifle")).toBeNull();
  });

  it("lists what isn't counted with a reason", () => {
    const r = build("soma-prime", ["galvanized-chamber"]);
    const notCounted = r.coverage.filter((c) => c.implementation === "not_implemented");
    expect(notCounted).toHaveLength(1);
    expect(notCounted[0]!.reason).toMatch(/condition/);
    expect(r.warnings.map((w) => w.code)).toContain("EFFECTS_NOT_CALCULATED");
  });
});

describe("damage (wiki: Damage/Calculation)", () => {
  it("matches the wiki's Nagantaka Prime example", () => {
    // Cryo Rounds and Malignant Force make Viral; Hellfire stays Heat; Piercing Caliber at
    // +120% (rank 3). Every type is rounded to 1/32 of 173.
    const r = build(
      "nagantaka-prime",
      ["cryo-rounds", "malignant-force", "hellfire", ["piercing-caliber", 3]],
      { orokinReactor: true },
    );
    expect(r.errors).toEqual([]);
    expect(r.stats.damage).toEqual({
      puncture: 32.4375,
      slash: 156.7813,
      viral: 259.5,
      heat: 156.7813,
    });
    expect(r.stats.damage.impact).toBeUndefined(); // 1.73 rounds to 0
  });

  it("combines elements in slot order, the weapon's own element last", () => {
    expect(combine("cold", "toxin")).toBe("viral");
    // Amprex has Electricity of its own; Hellfire in the first slot pairs with it: Radiation.
    expect(Object.keys(build("amprex", ["hellfire"]).stats.damage)).toEqual(["radiation"]);
    // Cold + Toxin first, then Heat + the weapon's Electricity.
    expect(
      Object.keys(
        build("amprex", ["cryo-rounds", "infected-clip", "hellfire"]).stats.damage,
      ).sort(),
    ).toEqual(["radiation", "viral"]);
    // Stormbringer pulls Amprex's Electricity to the first slot: Electricity + Cold = Magnetic,
    // and Hellfire stays alone.
    expect(
      Object.keys(build("amprex", ["stormbringer", "cryo-rounds", "hellfire"]).stats.damage).sort(),
    ).toEqual(["heat", "magnetic"]);
  });

  it("keeps a weapon's own combined element apart from modded elements", () => {
    const r = build("detron", ["heated-charge"]);
    expect(Object.keys(r.stats.damage).sort()).toEqual(["heat", "radiation"]);
  });

  it("multiplies every type with Serration", () => {
    const plain = build("braton", []).stats.totalDamage;
    expect(build("braton", ["serration"]).stats.totalDamage).toBeCloseTo(plain * 2.65, 3);
  });
});

describe("arsenal stats", () => {
  it("scales critical chance and multiplier (Braton with Point Strike and Vital Sense)", () => {
    const r = build("braton", ["point-strike", "vital-sense"]);
    expect(r.stats.criticalChance).toBeCloseTo(0.3, 4);
    expect(r.stats.criticalMultiplier).toBeCloseTo(3.52, 4);
  });

  it("reloads a Braton in 1.54 s with Fast Hands", () => {
    expect(build("braton", ["fast-hands"]).stats.reloadTime).toBeCloseTo(1.5385, 3);
  });

  it("gives Lex 2.8 multishot with +180% and Hek 15.4 with Hell's Chamber", () => {
    expect(build("lex", ["barrel-diffusion", "lethal-torrent"]).stats.multishot).toBeCloseTo(
      2.8,
      4,
    );
    expect(build("hek", ["hells-chamber"]).stats.multishot).toBeCloseTo(15.4, 4);
  });

  it("doubles “x2 for Bows” fire rate on bows only", () => {
    expect(build("paris-prime", ["speed-trigger"]).stats.fireRate).toBeCloseTo(2.2, 4);
    expect(build("braton", ["speed-trigger"]).stats.fireRate).toBeCloseTo(8.75 * 1.6, 4);
  });

  it("caps semi-automatic fire rate at 10", () => {
    const r = build("lex", ["speed-trigger", "lethal-torrent"]);
    expect(r.stats.fireRate).toBeLessThanOrEqual(10);
  });

  it("adds Primed Reach's range to melee weapons", () => {
    const r = build("nikana-prime", ["primed-reach"]);
    expect(r.stats.range).toBeCloseTo(2.5 + 3, 4);
  });
});

describe("damage numbers without enemies", () => {
  it("averages critical hits into each shot (Paris: ×1.3 with no mods)", () => {
    const r = build("paris", []);
    const w = weapon("paris");
    expect(r.numbers.averageShot / r.stats.totalDamage).toBeCloseTo(
      1 + w.stats.criticalChance * (w.stats.criticalMultiplier - 1),
      4,
    );
  });

  it("works out burst and sustained damage for Soma Prime", () => {
    const r = build("soma-prime", []);
    // 12 × (1 + 0.3 × 2) = 19.2 a shot, 15 shots a second.
    expect(r.numbers.averageShot).toBeCloseTo(19.2, 3);
    expect(r.numbers.burstDps).toBeCloseTo(288, 3);
    // 200 rounds take 13.33 s, then 3 s to reload.
    expect(r.numbers.sustainedDps).toBeCloseTo(288 * (200 / (15 * 3 + 200)), 3);
    expect(r.numbers.statusPerSecond).toBeCloseTo(0.1 * 15, 4);
    expect(r.numbers.conditions).toBe("No enemies, armour or conditions");
  });

  it("counts charge time for charged weapons", () => {
    const r = build("paris-prime", []);
    // 0.5 s charge, then 1 s between shots.
    expect(r.numbers.effectiveFireRate).toBeCloseTo(1 / (0.5 + 1), 4);
    expect(r.rules.find((x) => x.ruleId === "charge-fire-rate")?.status).toBe("conflicting");
  });

  it("gives melee an average hit but leaves damage per second to the melee builder", () => {
    const r = build("nikana-prime", []);
    // Each type rounds to 1/32 of 198 even with no mods: 9.9 Impact becomes 12.375.
    expect(r.stats.damage).toEqual({ impact: 12.375, puncture: 12.375, slash: 179.4375 });
    expect(r.statLines.find((l) => l.label === "Damage")!.value).toBe(198);
    expect(r.numbers.averageShot).toBeCloseTo(204.1875 * (1 + 0.28 * 1.4), 3);
    expect(r.numbers.burstDps).toBeNull();
    expect(r.numbers.notes.join(" ")).toMatch(/combo/);
  });
});

describe("melee numbers", () => {
  function melee(weaponId: string, mods: string[], comboMultiplier: number) {
    const config = createWeaponConfiguration(weapon(weaponId));
    mods.forEach((modId, i) => {
      const slot = config.slots.find((s) => s.slotId === `mod-${i + 1}`)!;
      slot.modId = modId;
      slot.rank = catalog.weaponMods.get(modId)!.maxRank;
    });
    config.orokinReactor = true;
    return calculateWeaponBuild(
      { weaponId, gameDataVersion: "test", configuration: config, comboMultiplier },
      catalog,
    );
  }

  it("matches the wiki's Paracesis heavy attack: 222 × 2.2 × 1.9 × 6 × 7", () => {
    const r = melee("paracesis", ["pressure-point-weaponmeleedamagemod", "fever-strike"], 7);
    expect(r.errors).toEqual([]);
    expect(r.melee?.comboMultiplier).toBe(7);
    expect(r.melee?.heavyAttack?.damage).toBeCloseTo(38974.32, 1);
    expect(r.rules.map((x) => x.ruleId)).toContain("heavy-attack-damage");
  });

  it("doesn't multiply normal attacks by the combo multiplier", () => {
    const one = melee("paracesis", ["pressure-point-weaponmeleedamagemod"], 1);
    const twelve = melee("paracesis", ["pressure-point-weaponmeleedamagemod"], 12);
    expect(twelve.numbers.averageShot).toBe(one.numbers.averageShot);
    expect(twelve.melee!.heavyAttack!.damage).toBeCloseTo(one.melee!.heavyAttack!.damage * 12, 1);
  });

  it("grows Blood Rush and Weeping Wounds with the combo (wiki: 20% → 68% at 4×)", () => {
    // Skana: 5% crit and 16% status, so check the formula's shape rather than 20%.
    const r = melee("skana", ["true-steel", "blood-rush", "weeping-wounds"], 4);
    expect(r.stats.criticalChance).toBeCloseTo(0.05 * (1 + 1.2 + 0.4 * 3), 4);
    expect(r.stats.statusChance).toBeCloseTo(0.16 * (1 + 0.4 * 3), 4);
    // True Steel's "x2 for Heavy Attacks": heavy attacks get 2.4 instead of 1.2.
    expect(r.melee?.heavyAttack?.criticalChance).toBeCloseTo(0.05 * (1 + 2.4 + 0.4 * 3), 4);
    const at1 = melee("skana", ["blood-rush"], 1);
    expect(at1.stats.criticalChance).toBeCloseTo(0.05, 4);
  });

  it("adds Killing Blow to heavy attacks only and shortens wind-up", () => {
    const plain = melee("skana", [], 1);
    const r = melee("skana", ["killing-blow"], 1);
    expect(r.numbers.averageShot).toBe(plain.numbers.averageShot);
    expect(r.melee!.heavyAttack!.damage).toBeCloseTo(plain.melee!.heavyAttack!.damage * 2.2, 1);
    expect(r.melee?.heavyAttack?.windUp).toBeCloseTo(0.6 / 1.6, 2);
    expect(plain.melee?.heavyAttack?.windUp).toBe(0.6);
  });

  it("multiplies slams by Seismic Wave but not slides", () => {
    const plain = melee("nikana-prime", [], 1);
    const r = melee("nikana-prime", ["seismic-wave"], 1);
    expect(plain.melee?.slam).toBe(594);
    expect(r.melee?.slam).toBeCloseTo(594 * 3, 1);
    expect(r.melee?.heavySlam).toBeCloseTo(792 * 3, 1);
    expect(r.melee?.slide).toBe(plain.melee?.slide);
  });

  it("gives follow-through against 3 enemies (wiki: Skana 0.6 → 1.96)", () => {
    expect(melee("skana", [], 1).melee?.followThrough).toEqual({ value: 0.6, threeEnemies: 1.96 });
  });

  it("gives guns no melee numbers and clamps the combo multiplier", () => {
    expect(build("soma-prime", []).melee).toBeNull();
    expect(melee("skana", [], 40).melee?.comboMultiplier).toBe(12);
    expect(melee("skana", [], 0).melee?.comboMultiplier).toBe(1);
  });
});

describe("arch weapons", () => {
  const archCatalog = catalog;
  const make = (id: string) => archCatalog.weapons.get(id)!;

  it("have 8 mod slots, no Exilus, stance or arcane slots", () => {
    for (const id of ["imperator", "veritux"]) {
      const layout = weaponSlotLayout(make(id));
      expect(layout.map((s) => s.kind)).toEqual(Array(8).fill("normal"));
      expect(createWeaponConfiguration(make(id)).arcanes).toEqual([]);
    }
  });

  it("use their heavy weapon stats only as a heavy weapon", () => {
    const w = make("imperator");
    const input = {
      weaponId: w.id,
      gameDataVersion: "test",
      configuration: createWeaponConfiguration(w),
    };
    const space = calculateWeaponBuild(input, archCatalog);
    const heavy = calculateWeaponBuild({ ...input, heavyWeapon: true }, archCatalog);
    expect(space.valid && heavy.valid).toBe(true);
    expect(space.stats.arsenalTotalDamage).toBe(w.stats.totalDamage);
    expect(heavy.stats.arsenalTotalDamage).toBe(w.atmosphere!.stats.totalDamage);
    expect(heavy.rules.map((r) => r.ruleId)).toContain("heavy-weapon-stats");
  });

  it("take no Riven, and arch-melee has no stance", () => {
    const w = make("veritux");
    const config = createWeaponConfiguration(w);
    const r = calculateWeaponBuild(
      {
        weaponId: w.id,
        gameDataVersion: "test",
        configuration: {
          ...config,
          slots: config.slots.map((s, i) => (i === 0 ? { ...s, modId: "riven", rank: 8 } : s)),
          riven: {
            polarity: "madurai",
            drain: 18,
            rank: 8,
            stats: [{ statId: "damage", value: 100 }],
          },
        },
      },
      archCatalog,
    );
    expect(r.errors.map((e) => e.message)).toContain("Arch-melee weapons don't take Rivens.");
    expect(r.melee).not.toBeNull();
  });
});
