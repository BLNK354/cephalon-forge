import { describe, expect, it } from "vitest";
import { weaponArcaneFits, weaponModFits, type Weapon } from "@cephalon-forge/shared";
import { buildCatalog } from "../src/build-catalog";
import { IssueLog } from "../src/issues";
import { LuaParseError, parseLuaTable } from "../src/lua-table";
import { weaponSourceVariantOf } from "../src/normalize/weapon-mods";
import { clean } from "../src/normalize/weapons";

// Synthetic fixtures. Names and numbers are made up and only exercise the code.

describe("parseLuaTable", () => {
  it("reads the subset the wiki's data modules use", () => {
    const value = parseLuaTable(`-- a comment
local data = {
  ["Gun A"] = { Name = "Gun A", Rate = 1.5, Tags = { "AOE", "PROJECTILE" }, Silent = true },
  Gun_B = { Name = 'Gun "B"', Note = "line\\nbreak", Missing = nil, }, --[[ block
  comment ]]
}
return data`);
    expect(value).toEqual({
      "Gun A": { Name: "Gun A", Rate: 1.5, Tags: ["AOE", "PROJECTILE"], Silent: true },
      Gun_B: { Name: 'Gun "B"', Note: "line\nbreak", Missing: null },
    });
  });

  it("reads `return { … }` and negative numbers", () => {
    expect(parseLuaTable("return { -2, 3.5e1, { } }")).toEqual([-2, 35, []]);
    // Unlimited ammo in the companion weapon table.
    expect(parseLuaTable("return { AmmoMax = math.huge }")).toEqual({ AmmoMax: null });
  });

  it("fails loudly on something it doesn't understand", () => {
    expect(() => parseLuaTable("return { x = function() end }")).toThrow(LuaParseError);
    expect(() => parseLuaTable("print('no table')")).toThrow(LuaParseError);
  });
});

const wikiWeapons = `return {
  ["Testgun"] = { Name = "Testgun", InternalName = "/W/Testgun", Class = "Rifle", Family = "Testgun", CompatibilityTags = { "ASSAULT_AMMO", "PROJECTILE" } },
  ["Testgun Prime"] = { Name = "Testgun Prime", InternalName = "/W/TestgunPrime", Class = "Rifle", Family = "Testgun", CompatibilityTags = { "" } },
  ["Testboom"] = { Name = "Testboom", InternalName = "/W/Testboom", Class = "Shotgun", CompatibilityTags = { "AOE" } },
  ["Testbow"] = { Name = "Testbow", InternalName = "/W/Testbow", Class = "Bow" },
  ["Testpistol"] = { Name = "Testpistol", InternalName = "/W/Testpistol", Class = "Shotgun Sidearm", Family = "Testpistol" },
  ["Testblade"] = { Name = "Testblade", InternalName = "/W/Testblade", Class = "Nikana", CompatibilityTags = { "NIKANAS_STANCE" } },
  ["Teststaff"] = { Name = "Teststaff", InternalName = "/W/Teststaff", Class = "Staff" },
  ["Testglaive"] = { Name = "Testglaive", InternalName = "/W/Testglaive", Class = "Glaive" },
  ["Exalted Thing"] = { Name = "Exalted Thing", InternalName = "/W/Exalted", Class = "Exalted Weapon" },
}`;

const wikiMods = `local modData = { Mods = {
  ["Test Serration"] = { Name = "Test Serration", InternalName = "/Lotus/Upgrades/Mods/Rifle/Dmg" },
  ["Test No Aoe"] = { Name = "Test No Aoe", InternalName = "/Lotus/Upgrades/Mods/Rifle/NoAoe", IncompatibilityTags = { "AOE" } },
  ["Test Ammo"] = { Name = "Test Ammo", InternalName = "/Lotus/Upgrades/Mods/Rifle/Ammo", CompatibilityTags = { "SNIPER_AMMO", "ASSAULT_AMMO" } },
  ["Test Stance"] = { Name = "Test Stance", InternalName = "/Lotus/Weapons/Tenno/Melee/MeleeTrees/Katana", CompatibilityTags = { "NIKANAS_STANCE" } },
  ["Test Semi"] = { Name = "Test Semi", InternalName = "/Lotus/Upgrades/Mods/Rifle/Semi", CompatibilityTags = { "SEMI_AUTO" } },
} }
return modData`;

const gun = (overrides: Record<string, unknown>) => ({
  uniqueName: "/W/Testgun",
  name: "Testgun",
  type: "Rifle",
  productCategory: "LongGuns",
  criticalChance: 0.30000001,
  criticalMultiplier: 3,
  procChance: 0.10000002,
  fireRate: 15.000001,
  multishot: 1,
  magazineSize: 60,
  reloadTime: 2,
  totalDamage: 30,
  damage: { total: 30, impact: 10, puncture: 0, slash: 20, heat: 0 },
  polarities: ["madurai"],
  exilusPolarity: "naramon",
  trigger: "Auto",
  attacks: [
    {
      name: "Normal",
      speed: 15,
      crit_chance: 30,
      crit_mult: 3,
      status_chance: 10,
      damage: { impact: 10, slash: 20 },
    },
  ],
  disposition: 4,
  ...overrides,
});

const rawWeapons = [
  gun({}),
  gun({ uniqueName: "/W/TestgunPrime", name: "Testgun Prime", trigger: "Semi", maxLevelCap: 40 }),
  gun({ uniqueName: "/W/Testboom", name: "Testboom", type: "Shotgun" }),
  gun({ uniqueName: "/W/Testbow", name: "Testbow", type: "Bow", magazineSize: undefined }),
  gun({
    uniqueName: "/W/Testpistol",
    name: "Testpistol",
    type: "Pistol",
    productCategory: "Pistols",
  }),
  gun({
    uniqueName: "/W/Testblade",
    name: "Testblade",
    type: "Melee",
    productCategory: "Melee",
    stancePolarity: "madurai",
    range: 2.5,
  }),
  // A melee weapon the source types as a rifle: the slot decides.
  gun({ uniqueName: "/W/Teststaff", name: "Teststaff", type: "Rifle", productCategory: "Melee" }),
  gun({ uniqueName: "/W/Testglaive", name: "Testglaive", type: "Melee", productCategory: "Melee" }),
  gun({ uniqueName: "/W/Exalted", name: "Exalted Thing" }),
  gun({ uniqueName: "/W/Amp", name: "Some Amp", type: "Pistol", productCategory: "OperatorAmps" }),
  gun({
    uniqueName: "/W/Zaw",
    name: "Zaw Strike",
    type: "Zaw Component",
    productCategory: "Pistols",
  }),
  gun({ uniqueName: "/W/NotOnWiki", name: "Brand New" }),
];

const weaponMod = (overrides: Record<string, unknown>) => ({
  uniqueName: "/Lotus/Upgrades/Mods/Rifle/Dmg",
  name: "Test Serration",
  type: "Primary Mod",
  polarity: "madurai",
  rarity: "Common",
  baseDrain: 4,
  fusionLimit: 1,
  compatName: "Rifle",
  levelStats: [{ stats: ["+10% Damage"] }, { stats: ["+20% Damage"] }],
  ...overrides,
});

const rawMods = [
  weaponMod({}),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Rifle/NoAoe",
    name: "Test No Aoe",
    compatName: "Rifle (No Aoe)",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Rifle/Ammo",
    name: "Test Ammo",
    compatName: "PRIMARY",
  }),
  weaponMod({ uniqueName: "/Lotus/Upgrades/Mods/Rifle/Semi", name: "Test Semi" }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Shotgun/Dmg",
    name: "Test Point Blank",
    type: "Shotgun Mod",
    compatName: "Shotgun",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Syndicate/A",
    name: "Test Augment",
    compatName: "Testgun",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Syndicate/B",
    name: "Test Prime Augment",
    compatName: "Testgun Prime",
  }),
  // A shotgun augment for a secondary: found in the other slot.
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Syndicate/C",
    name: "Test Cross Augment",
    type: "Shotgun Mod",
    compatName: "Testpistol",
  }),
  weaponMod({
    uniqueName: "/Lotus/Weapons/Tenno/Melee/MeleeTrees/Katana",
    name: "Test Stance",
    type: "Stance Mod",
    compatName: "Nikanas",
  }),
  // No wiki tag: falls back to the class by name ("Staves" ~ "Staff").
  weaponMod({
    uniqueName: "/Lotus/Weapons/Tenno/Melee/MeleeTrees/Staff",
    name: "Staff Stance",
    type: "Stance Mod",
    compatName: "Staves",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Melee/Class",
    name: "Nikana Only",
    type: "Melee Mod",
    compatName: "Nikanas",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Melee/Throw",
    name: "Test Power Throw",
    type: "Melee Mod",
    compatName: "Thrown Melee",
  }),
  // A Flawed copy: same name, different path, no wiki entry of its own.
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Rifle/Beginner/NoAoe",
    name: "Test No Aoe",
    compatName: "Rifle (No Aoe)",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Rifle/Mystery",
    name: "Mystery",
    compatName: "Nothing Here",
  }),
  weaponMod({
    uniqueName: "/Lotus/Upgrades/Mods/Randomized/Riven",
    name: "Rifle Riven Mod",
    type: "Rifle Riven Mod",
  }),
];

const arcane = (name: string, type: string) => ({
  uniqueName: `/Lotus/Upgrades/CosmeticEnhancers/${name.replace(/ /g, "")}`,
  name,
  type,
  rarity: "Rare",
  levelStats: [{ stats: ["+1%"] }, { stats: ["+2%"] }],
});

function build() {
  const log = new IssueLog();
  const result = buildCatalog(
    {
      warframes: [],
      mods: rawMods,
      arcanes: [
        arcane("Primary Test", "Primary Arcane"),
        arcane("Shotgun Test", "Shotgun Arcane"),
        arcane("Melee Test", "Melee Arcane"),
        arcane("Kitgun Test", "Kitgun Arcane"),
      ],
      weapons: rawWeapons,
      wiki: { weapons: [wikiWeapons], mods: wikiMods },
      modularWeapons: false,
    },
    "fixture",
    log,
  );
  const weapon = (id: string) => result.catalog.weapons.find((w) => w.id === id)!;
  const mod = (id: string) => result.catalog.weaponMods.find((m) => m.id === id)!;
  const fitting = (modId: string) =>
    result.catalog.weapons.filter((w) => weaponModFits(mod(modId), w)).map((w) => w.id);
  return { ...result, log, weapon, mod, fitting };
}

describe("normalizeWeapons", () => {
  it("keeps buildable weapons and says why the rest were left out", () => {
    const { catalog, excluded } = build();
    expect(catalog.weapons.map((w) => w.id).sort()).toEqual([
      "testblade",
      "testboom",
      "testbow",
      "testglaive",
      "testgun",
      "testgun-prime",
      "testpistol",
      "teststaff",
    ]);
    expect(Object.fromEntries(excluded.map((e) => [e.name, e.reason]))).toMatchObject({
      "Exalted Thing": expect.stringContaining("Exalted"),
      "Some Amp": expect.stringContaining("amp"),
      "Brand New": expect.stringContaining("no wiki entry"),
    });
    // Zaw parts are read as parts of the hand-written Zaws, not weapons or exclusions.
    expect(excluded.map((e) => e.name)).not.toContain("Zaw Strike");
  });

  it("cleans single-precision noise and turns attack percentages into fractions", () => {
    expect(clean(0.30000001)).toBe(0.3);
    expect(clean(15.000001)).toBe(15);
    expect(clean(2.1666667)).toBe(2.16667);
    const { weapon } = build();
    expect(weapon("testgun").stats).toMatchObject({
      criticalChance: 0.3,
      statusChance: 0.1,
      fireRate: 15,
      damage: { impact: 10, slash: 20 },
    });
    expect(weapon("testgun").attacks[0]).toMatchObject({ criticalChance: 0.3, statusChance: 0.1 });
  });

  it("takes slot from the product category and class from the wiki", () => {
    const { weapon } = build();
    expect(weapon("teststaff")).toMatchObject({ slot: "melee", type: "melee", classId: "staff" });
    expect(weapon("testpistol")).toMatchObject({ slot: "secondary", type: "pistol" });
    expect(weapon("testblade").melee?.range).toBe(2.5);
    expect(weapon("testblade").stats.multishot).toBeNull();
    expect(weapon("testgun-prime")).toMatchObject({ maxRank: 40, familyName: "Testgun" });
    expect(weapon("testgun").maxRank).toBe(30);
  });

  it("adds tags the wiki leaves out and drops empty ones", () => {
    const { weapon } = build();
    expect(weapon("testgun-prime").compatibilityTags).toEqual(["SEMI_AUTO"]);
    expect(weapon("testglaive").compatibilityTags).toEqual(["THROWN"]);
  });
});

describe("normalizeWeaponMods", () => {
  it("fits generic groups by DE's weapon type", () => {
    const { fitting } = build();
    expect(fitting("test-serration")).toEqual(["testbow", "testgun", "testgun-prime"]);
    expect(fitting("test-point-blank")).toEqual(["testboom"]);
  });

  it("treats the wiki's required tags as any-of, and honours excluded tags", () => {
    const { fitting, mod } = build();
    expect(mod("test-ammo").compatibility).toMatchObject({
      anyOfTags: ["ASSAULT_AMMO", "SNIPER_AMMO"],
    });
    expect(fitting("test-ammo")).toEqual(["testgun"]);
    expect(fitting("test-no-aoe")).not.toContain("testboom");
    expect(fitting("test-semi")).toEqual(["testgun-prime"]);
  });

  it("gives a Flawed copy the tags of the wiki entry with its name", () => {
    const { mod } = build();
    expect(mod("test-no-aoe-beginner").compatibility).toMatchObject({ excludedTags: ["AOE"] });
  });

  it("resolves weapon names to a family, a single weapon, or another slot", () => {
    const { fitting, mod } = build();
    expect(fitting("test-augment")).toEqual(["testgun", "testgun-prime"]);
    expect(fitting("test-prime-augment")).toEqual(["testgun-prime"]);
    expect(mod("test-cross-augment").compatibility).toMatchObject({ slot: "secondary" });
    expect(fitting("test-cross-augment")).toEqual(["testpistol"]);
  });

  it("fits stances by tag or class, and melee class mods by the stance tag", () => {
    const { fitting, mod } = build();
    expect(mod("test-stance").category).toBe("stance");
    expect(fitting("test-stance")).toEqual(["testblade"]);
    expect(fitting("staff-stance")).toEqual(["teststaff"]);
    expect(fitting("nikana-only")).toEqual(["testblade"]);
    expect(fitting("test-power-throw")).toEqual(["testglaive"]);
  });

  it("flags targets it can't resolve and leaves Rivens out", () => {
    const { mod, log, catalog } = build();
    expect(mod("mystery").compatibility).toEqual({
      kind: "unresolved",
      sourceTarget: "Nothing Here",
    });
    expect(log.items.map((i) => i.code)).toContain("UNRESOLVED_MOD_TARGET");
    expect(catalog.weaponMods.some((m) => m.name.includes("Riven"))).toBe(false);
  });

  it("tags weapon mod variants from the path", () => {
    expect(weaponSourceVariantOf("/Lotus/Upgrades/Mods/Rifle/WeaponDamageAmountMod")).toBe(
      "standard",
    );
    expect(weaponSourceVariantOf("/Lotus/Upgrades/Mods/Rifle/Expert/X")).toBe("expert");
    expect(weaponSourceVariantOf("/Lotus/Upgrades/Mods/PvPMods/Rifle/X")).toBe("pvp");
    expect(weaponSourceVariantOf("/Lotus/Weapons/Tenno/Melee/MeleeTrees/X")).toBe("standard");
    expect(weaponSourceVariantOf("/Lotus/Somewhere/Else")).toBe("other");
  });
});

describe("weapon arcanes", () => {
  it("keeps primary, secondary and melee arcanes, with bow and shotgun limits", () => {
    const { catalog, weapon } = build();
    expect(catalog.weaponArcanes.map((a) => a.id)).toEqual([
      "kitgun-test",
      "melee-test",
      "primary-test",
      "shotgun-test",
    ]);
    // Kitgun arcanes go on Kitguns only.
    const kitgunArcane = catalog.weaponArcanes.find((a) => a.id === "kitgun-test")!;
    expect(kitgunArcane.modular).toBe("kitgun");
    expect(weaponArcaneFits(kitgunArcane, weapon("testpistol"))).toBe(false);
    const shotgunArcane = catalog.weaponArcanes.find((a) => a.id === "shotgun-test")!;
    const fits = (w: Weapon) => weaponArcaneFits(shotgunArcane, w);
    expect(fits(weapon("testboom"))).toBe(true);
    expect(fits(weapon("testgun"))).toBe(false);
  });
});

describe("whole fixture", () => {
  it("passes the catalog checks", () => {
    const { log } = build();
    expect(log.errors).toEqual([]);
  });
});
