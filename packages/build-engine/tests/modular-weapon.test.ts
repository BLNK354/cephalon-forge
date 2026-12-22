import { describe, expect, it } from "vitest";
import {
  getModsForWeapon,
  weaponArcanes,
  weaponMods,
  weaponParts,
  weapons,
} from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  createWeaponConfiguration,
  makeWeaponBuilds,
  MODULAR_ARCANE_SLOT,
  type WeaponCatalog,
} from "../src";

const catalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
  weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
};

function calc(weaponId: string, change: (c: BuildConfiguration) => BuildConfiguration = (c) => c) {
  const configuration = change(createWeaponConfiguration(catalog.weapons.get(weaponId)!));
  return calculateWeaponBuild({ weaponId, gameDataVersion: "test", configuration }, catalog);
}
const parts =
  (weaponParts: BuildConfiguration["weaponParts"]) =>
  (c: BuildConfiguration): BuildConfiguration => ({ ...c, weaponParts });
const codes = (r: ReturnType<typeof calc>) => r.errors.map((e) => e.code);

describe("Kitguns", () => {
  it("start gilded with their default parts and two arcane slots", () => {
    const config = createWeaponConfiguration(catalog.weapons.get("catchmoon-secondary")!);
    expect(config.weaponParts).toEqual({ gilded: true, grip: "ramble", loader: "arcroid" });
    expect(config.arcanes.map((a) => a.slotId)).toEqual(["arcane-1", MODULAR_ARCANE_SLOT]);
    expect(calc("catchmoon-secondary").valid).toBe(true);
  });

  // Expected numbers: the wiki's generated Kitgun builds (Module:Modular/data/kitgun).
  it("takes damage and fire rate from the grip, the rest from the loader (Gaze, Haymaker, Killstream)", () => {
    const r = calc(
      "gaze-secondary",
      parts({ gilded: true, grip: "haymaker", loader: "killstream" }),
    );
    expect(r.valid).toBe(true);
    // The arsenal's damage rounding applies on top (damageQuantization).
    expect(r.stats.damage.puncture).toBeCloseTo(8, 0);
    expect(r.stats.damage.radiation).toBeCloseTo(12, 0);
    expect(r.stats.fireRate).toBe(12);
    expect(r.stats.criticalChance).toBeCloseTo(0.39);
    expect(r.stats.criticalMultiplier).toBeCloseTo(2.3);
    expect(r.stats.statusChance).toBeCloseTo(0.17);
    expect(r.stats.magazineSize).toBe(31);
    expect(r.stats.reloadTime).toBe(1.3);
    expect(r.modular).toMatchObject({ kind: "kitgun", range: 21 });
  });

  it("builds primary Kitguns with primary grips (Tombfinger, Tremor, Splat)", () => {
    const r = calc("tombfinger-primary", parts({ gilded: true, grip: "tremor", loader: "splat" }));
    expect(r.valid).toBe(true);
    expect(r.stats.damage.impact).toBeCloseTo(69, 0);
    expect(r.stats.damage.radiation).toBeCloseTo(47, 0);
    expect(r.stats.fireRate).toBe(2.13);
    expect(r.stats.criticalChance).toBeCloseTo(0.38);
    expect(r.stats.magazineSize).toBe(23);
    expect(r.modular?.range).toBeNull();
  });

  it("refuses parts that don't belong, and parts on other weapons", () => {
    expect(
      codes(calc("catchmoon-secondary", parts({ gilded: true, grip: "brash", loader: "zip" }))),
    ).toContain("WRONG_PART");
    expect(codes(calc("catchmoon-secondary", parts({ gilded: true, grip: "gibber" })))).toContain(
      "MISSING_PART",
    );
    expect(
      codes(
        calc(
          "catchmoon-secondary",
          parts({ gilded: true, grip: "gibber", loader: "zip", link: "jai" }),
        ),
      ),
    ).toContain("WRONG_PART");
    expect(codes(calc("soma", parts({ gilded: true, grip: "gibber", loader: "zip" })))).toContain(
      "NOT_MODULAR",
    );
  });
});

describe("Zaws", () => {
  // Expected numbers: the wiki's Zaw Stats table.
  it("add the grip's and link's damage to the Strike's (Balla, Korb, Jai)", () => {
    const r = calc("balla-dagger", parts({ gilded: true, grip: "korb", link: "jai" }));
    expect(r.valid).toBe(true);
    expect(r.stats.totalDamage).toBeCloseTo(248);
    expect(r.stats.fireRate).toBeCloseTo(0.949);
    expect(r.stats.criticalChance).toBeCloseTo(0.18);
  });

  it("multiply two-handed damage by the Strike's factor (Plague Keewar, Seekalla, Vargeet II Ruhang)", () => {
    const r = calc(
      "plague-keewar-staff",
      parts({ gilded: true, grip: "seekalla", link: "vargeet-ii-ruhang" }),
    );
    expect(r.valid).toBe(true);
    expect(r.stats.totalDamage).toBeCloseTo(268.6);
    expect(r.stats.criticalChance).toBeCloseTo(0.32);
    expect(r.stats.statusChance).toBeCloseTo(0.14);
    expect(r.stats.fireRate).toBeCloseTo(0.9);
    expect(
      calc("cyath-polearm", parts({ gilded: true, grip: "jayap", link: "jai" })).stats.totalDamage,
    ).toBeCloseTo(244.1, 1);
  });

  it("need a grip with the right hands", () => {
    expect(
      codes(calc("balla-dagger", parts({ gilded: true, grip: "shtung", link: "jai" }))),
    ).toContain("WRONG_PART");
    expect(calc("balla-staff", parts({ gilded: true, grip: "shtung", link: "jai" })).valid).toBe(
      true,
    );
  });

  it("take their class's stances", () => {
    const zaw = catalog.weapons.get("balla-dagger")!;
    const stance = getModsForWeapon(zaw).find(
      (m) => m.category === "stance" && m.sourceVariant === "standard",
    );
    expect(stance).toBeDefined();
    const r = calc("balla-dagger", (c) => ({
      ...c,
      slots: c.slots.map((s) =>
        s.slotId === "stance" ? { ...s, modId: stance!.id, rank: stance!.maxRank } : s,
      ),
    }));
    expect(r.valid).toBe(true);
    expect(r.capacity.stanceBonus).toBeGreaterThan(0);
  });
});

describe("gilding and Kitgun or Zaw arcanes", () => {
  const withArcane =
    (slotId: string, arcaneId: string, gilded = true) =>
    (c: BuildConfiguration) => ({
      ...c,
      weaponParts: { ...c.weaponParts!, gilded },
      arcanes: c.arcanes.map((a) => (a.slotId === slotId ? { slotId, arcaneId, rank: 3 } : a)),
    });

  it("puts Zaw arcanes in the Zaw's own slot, beside a melee arcane", () => {
    const r = calc("balla-staff", (c) =>
      withArcane(
        "arcane-1",
        "melee-duplicate",
      )(withArcane(MODULAR_ARCANE_SLOT, "exodia-triumph")(c)),
    );
    expect(r.valid).toBe(true);
    expect(r.arcanes.map((a) => a.arcaneId)).toEqual(["melee-duplicate", "exodia-triumph"]);
  });

  it("keeps each arcane to its slot and kind", () => {
    expect(codes(calc("balla-staff", withArcane("arcane-1", "exodia-triumph")))).toContain(
      "INCOMPATIBLE_SLOT",
    );
    expect(
      codes(calc("balla-staff", withArcane(MODULAR_ARCANE_SLOT, "melee-duplicate"))),
    ).toContain("INCOMPATIBLE_SLOT");
    expect(codes(calc("balla-staff", withArcane(MODULAR_ARCANE_SLOT, "pax-bolt")))).toContain(
      "WRONG_WEAPON",
    );
    expect(calc("gaze-primary", withArcane(MODULAR_ARCANE_SLOT, "pax-bolt")).valid).toBe(true);
    expect(
      codes(
        calc("soma", (c) => ({
          ...c,
          arcanes: [{ slotId: MODULAR_ARCANE_SLOT, arcaneId: "pax-bolt", rank: 3 }],
        })),
      ),
    ).toContain("INVALID_SLOT");
  });

  it("needs a gilded weapon for Kitgun or Zaw arcanes and Forma", () => {
    expect(
      codes(calc("gaze-primary", withArcane(MODULAR_ARCANE_SLOT, "pax-bolt", false))),
    ).toContain("NOT_GILDED");
    const forma = (gilded: boolean) =>
      calc("gaze-primary", (c) => ({
        ...c,
        weaponParts: { ...c.weaponParts!, gilded },
        slots: c.slots.map((s) =>
          s.slotId === "mod-1" ? { ...s, polarityOverride: "madurai" } : s,
        ),
      }));
    expect(codes(forma(false))).toContain("NOT_GILDED");
    expect(forma(true).valid).toBe(true);
  });
});

describe("the weapon build maker on Kitguns and Zaws", () => {
  it("keeps the chosen parts and fills the Zaw's own arcane slot", () => {
    const configuration = {
      ...createWeaponConfiguration(catalog.weapons.get("plague-kripath-polearm")!),
      orokinReactor: true,
      weaponParts: { gilded: true, grip: "shtung", link: "vargeet-ii-ruhang" },
    };
    const made = makeWeaponBuilds(
      { weaponId: "plague-kripath-polearm", gameDataVersion: "test", configuration },
      catalog,
      "critical",
      { maxForma: 2, arcanes: true },
    );
    expect(made.length).toBeGreaterThan(0);
    for (const b of made) {
      expect(b.configuration.weaponParts).toEqual(configuration.weaponParts);
      const r = calculateWeaponBuild(
        {
          weaponId: "plague-kripath-polearm",
          gameDataVersion: "test",
          configuration: b.configuration,
        },
        catalog,
      );
      expect(r.valid).toBe(true);
    }
    expect(made[0]!.addedArcanes).toContain("exodia-triumph");
  });

  it("leaves an ungilded Kitgun's own arcane slot empty", () => {
    const configuration = {
      ...createWeaponConfiguration(catalog.weapons.get("catchmoon-primary")!),
      orokinReactor: true,
      weaponParts: { gilded: false, grip: "tremor", loader: "bellows" },
    };
    const [made] = makeWeaponBuilds(
      { weaponId: "catchmoon-primary", gameDataVersion: "test", configuration },
      catalog,
      "sustained",
      { maxForma: 0, arcanes: true },
    );
    expect(
      made!.configuration.arcanes.find((a) => a.slotId === MODULAR_ARCANE_SLOT)?.arcaneId,
    ).toBeNull();
  });
});
