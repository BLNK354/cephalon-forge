import { describe, expect, it } from "vitest";
import { weaponArcanes, weaponParts, weaponMods, weapons } from "@cephalon-forge/game-data";
import { RIVEN_MOD_ID, type Riven } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  checkRiven,
  createWeaponConfiguration,
  rivenClass,
  rivenStat,
  rivenValueRange,
  type WeaponCatalog,
} from "../src";

// Ranges below are the wiki's Riven Mods overview tables (rank 8, disposition 1.2).
const catalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
  weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
};
const weapon = (id: string) => catalog.weapons.get(id)!;
const stat = (id: string) => rivenStat(id)!;
const round1 = (r: { min: number; max: number } | null) =>
  r && { min: Number(r.min.toFixed(1)), max: Number(r.max.toFixed(1)) };

describe("Riven value ranges", () => {
  it("matches the rifle table", () => {
    expect(round1(rivenValueRange(stat("criticalChance"), "rifle", 8, 2, false, true))).toEqual({
      min: 160.4,
      max: 196,
    });
    expect(round1(rivenValueRange(stat("damage"), "rifle", 8, 3, true, true))).toEqual({
      min: 167.1,
      max: 204.2,
    });
    expect(round1(rivenValueRange(stat("criticalChance"), "rifle", 8, 3, true, false))).toEqual({
      min: -148.5,
      max: -121.5,
    });
    // Recoil is shown negative when it helps.
    expect(round1(rivenValueRange(stat("recoil"), "rifle", 8, 3, true, true))).toEqual({
      min: -111.4,
      max: -91.1,
    });
  });

  it("matches the pistol damage and faction columns", () => {
    expect(round1(rivenValueRange(stat("damage"), "pistol", 8, 3, true, true))).toEqual({
      min: 222.3,
      max: 271.8,
    });
    const faction = rivenValueRange(stat("grineer"), "pistol", 8, 2, false, true)!;
    expect(faction.min).toBeCloseTo(1.48, 2);
    expect(faction.max).toBeCloseTo(1.59, 2);
    const curse = rivenValueRange(stat("grineer"), "pistol", 8, 2, true, false)!;
    expect(curse.min).toBeCloseTo(0.706, 2);
    expect(curse.max).toBeCloseTo(0.759, 2);
  });

  it("scales with rank: rank 0 is a ninth of rank 8", () => {
    const r8 = rivenValueRange(stat("multishot"), "rifle", 8, 2, false, true)!;
    const r0 = rivenValueRange(stat("multishot"), "rifle", 0, 2, false, true)!;
    expect(r0.max).toBeCloseTo(r8.max / 9, 6);
  });

  it("sorts weapons into Riven classes", () => {
    expect(rivenClass(weapon("soma-prime"))).toBe("rifle");
    expect(rivenClass(weapon("lenz"))).toBe("rifle");
    expect(rivenClass(weapon("hek"))).toBe("shotgun");
    expect(rivenClass(weapon("lex-prime"))).toBe("pistol");
    expect(rivenClass(weapon("nikana-prime"))).toBe("melee");
  });
});

const riven = (stats: [string, number][], extra: Partial<Riven> = {}): Riven => ({
  polarity: "madurai",
  rank: 8,
  drain: 18,
  stats: stats.map(([statId, value]) => ({ statId, value })),
  ...extra,
});
const codes = (r: { errors: { code: string }[]; warnings: { code: string }[] }) => ({
  errors: r.errors.map((e) => e.code),
  warnings: r.warnings.map((w) => w.code),
});

describe("Riven rules", () => {
  const soma = weapon("soma-prime");

  it("accepts a well-formed Riven", () => {
    const r = riven([
      ["criticalChance", 180],
      ["multishot", 100],
    ]);
    expect(codes(checkRiven(r, soma))).toEqual({ errors: [], warnings: [] });
  });

  it("needs 2 or 3 bonuses and at most one curse", () => {
    expect(codes(checkRiven(riven([["criticalChance", 180]]), soma)).errors).toContain(
      "RIVEN_BONUS_COUNT",
    );
    const twoCurses = riven([
      ["criticalChance", 180],
      ["multishot", 100],
      ["zoom", -30],
      ["recoil", 60],
    ]);
    expect(codes(checkRiven(twoCurses, soma)).errors).toContain("RIVEN_CURSE_COUNT");
  });

  it("refuses traits the class can't roll, repeats and curse-free traits as curses", () => {
    expect(
      codes(
        checkRiven(
          riven([
            ["range", 1],
            ["damage", 150],
          ]),
          soma,
        ),
      ).errors,
    ).toContain("RIVEN_STAT_NOT_FOR_CLASS");
    expect(
      codes(
        checkRiven(
          riven([
            ["damage", 150],
            ["damage", 150],
          ]),
          soma,
        ),
      ).errors,
    ).toContain("RIVEN_REPEATED_STAT");
    expect(
      codes(
        checkRiven(
          riven([
            ["damage", 150],
            ["multishot", 100],
            ["cold", -50],
          ]),
          soma,
        ),
      ).errors,
    ).toContain("RIVEN_CURSE_NOT_ALLOWED");
  });

  it("warns about values no Riven rolls", () => {
    const r = riven([
      ["criticalChance", 400],
      ["multishot", 100],
    ]);
    expect(codes(checkRiven(r, soma))).toEqual({
      errors: [],
      warnings: ["RIVEN_VALUE_OUT_OF_RANGE"],
    });
  });

  it("warns about physical types the weapon barely has", () => {
    // Soma Prime is mostly Slash and Puncture, with little Impact.
    const share = soma.stats.damage.impact! / soma.stats.totalDamage;
    expect(share).toBeLessThan(0.25);
    const r = riven([
      ["impact", 200],
      ["multishot", 100],
    ]);
    expect(codes(checkRiven(r, soma)).warnings).toContain("RIVEN_UNLIKELY_STAT");
  });
});

describe("Rivens in a weapon build", () => {
  function build(weaponId: string, slotId: string, r: Riven | undefined) {
    const configuration = createWeaponConfiguration(weapon(weaponId));
    const slot = configuration.slots.find((s) => s.slotId === slotId)!;
    slot.modId = RIVEN_MOD_ID;
    slot.rank = r?.rank ?? 0;
    if (r) configuration.riven = r;
    return calculateWeaponBuild({ weaponId, gameDataVersion: "test", configuration }, catalog);
  }

  it("counts its stats and its capacity like a mod", () => {
    const r = build(
      "soma-prime",
      "mod-1",
      riven([
        ["criticalChance", 180],
        ["multishot", 100],
        ["grineer", 1.5],
      ]),
    );
    expect(r.errors).toEqual([]);
    // 30% × (1 + 1.8); multishot 1 × 2.
    expect(r.stats.criticalChance).toBeCloseTo(0.84, 4);
    expect(r.stats.multishot).toBeCloseTo(2, 4);
    // Mod 1 is Madurai like the Riven: 18 halves to 9.
    expect(r.slots.find((s) => s.slotId === "mod-1")).toMatchObject({
      modId: RIVEN_MOD_ID,
      drain: 9,
      relation: "match",
    });
    expect(r.coverage.find((c) => c.text === "x1.5 Damage to Grineer")?.implementation).toBe(
      "not_implemented",
    );
    expect(r.rules.map((x) => x.ruleId)).toContain("riven-values");
  });

  it("refuses the Exilus slot and a slot with no Riven typed in", () => {
    const exilus = build(
      "soma-prime",
      "exilus",
      riven([
        ["damage", 150],
        ["multishot", 100],
      ]),
    );
    expect(exilus.errors.map((e) => e.code)).toContain("INCOMPATIBLE_SLOT");
    expect(build("soma-prime", "mod-1", undefined).errors.map((e) => e.code)).toContain(
      "UNKNOWN_MOD",
    );
  });

  it("gives melee Riven critical chance double for heavy attacks", () => {
    const r = build(
      "nikana-prime",
      "mod-1",
      riven([
        ["criticalChance", 200],
        ["damage", 150],
      ]),
    );
    expect(r.errors).toEqual([]);
    expect(r.stats.criticalChance).toBeCloseTo(0.28 * 3, 4);
    expect(r.melee?.heavyAttack?.criticalChance).toBeCloseTo(0.28 * 5, 4);
  });
});
