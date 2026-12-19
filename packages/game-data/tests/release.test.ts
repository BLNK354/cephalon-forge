import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AbilityListSchema,
  ArcaneListSchema,
  CompanionListSchema,
  CompanionModListSchema,
  GameDataManifestSchema,
  ModListSchema,
  SHARD_COLORS,
  ShardListSchema,
  WarframeListSchema,
  WeaponArcaneListSchema,
  WeaponListSchema,
  WeaponModListSchema,
} from "@cephalon-forge/shared";
import { currentRelease } from "../src/current.generated";
import {
  abilities,
  arcanes,
  companionMods,
  companions,
  getArcanesForWeapon,
  getCompanion,
  getModsForCompanion,
  getModsForWeapon,
  getSpecificMods,
  getSpecificWeaponMods,
  getVariants,
  getWarframe,
  getWeapon,
  getWeaponVariants,
  manifest,
  mods,
  shards,
  warframes,
  weaponArcanes,
  weaponMods,
  weapons,
} from "../src";

// These run against the real published data, so a bad release can't ship quietly.
describe("current release", () => {
  it("matches current.json", () => {
    const pointer = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../current.json"), "utf8"),
    ) as { currentVersion: string };
    expect(manifest.version).toBe(pointer.currentVersion);
  });

  it("passes every shared schema", () => {
    expect(() => GameDataManifestSchema.parse(currentRelease.manifest)).not.toThrow();
    expect(WarframeListSchema.safeParse(currentRelease.warframes).success).toBe(true);
    expect(AbilityListSchema.safeParse(currentRelease.abilities).success).toBe(true);
    expect(ModListSchema.safeParse(currentRelease.mods).success).toBe(true);
    expect(ArcaneListSchema.safeParse(currentRelease.arcanes).success).toBe(true);
    expect(ShardListSchema.safeParse(currentRelease.shards).success).toBe(true);
    expect(WeaponListSchema.safeParse(currentRelease.weapons).success).toBe(true);
    expect(WeaponModListSchema.safeParse(currentRelease.weaponMods).success).toBe(true);
    expect(WeaponArcaneListSchema.safeParse(currentRelease.weaponArcanes).success).toBe(true);
    expect(CompanionListSchema.safeParse(currentRelease.companions).success).toBe(true);
    expect(CompanionModListSchema.safeParse(currentRelease.companionMods).success).toBe(true);
  });

  it("has counts matching its manifest", () => {
    expect(manifest.counts).toEqual({
      warframes: warframes.length,
      abilities: abilities.length,
      mods: mods.length,
      arcanes: arcanes.length,
      shards: shards.length,
      weapons: weapons.length,
      weaponMods: weaponMods.length,
      weaponArcanes: weaponArcanes.length,
      companions: companions.length,
      companionMods: companionMods.length,
    });
  });

  it("has unique ids and no dangling references", () => {
    for (const list of [
      warframes,
      abilities,
      mods,
      arcanes,
      shards,
      weapons,
      weaponMods,
      weaponArcanes,
      companions,
      companionMods,
    ]) {
      expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
    }
    const abilityIds = new Set(abilities.map((a) => a.id));
    for (const w of warframes) {
      for (const id of w.abilityIds) expect(abilityIds.has(id), `${w.id} → ${id}`).toBe(true);
    }
    for (const m of mods) {
      if (m.compatibility.kind === "warframe-specific") {
        for (const id of m.compatibility.warframeIds) {
          expect(getWarframe(id), `${m.id} → ${id}`).toBeDefined();
        }
      }
    }
  });

  it("gives every weapon a class and plenty of mods, and every melee weapon a stance", () => {
    for (const w of weapons) {
      expect(w.className, w.id).toBeTruthy();
      const fitting = getModsForWeapon(w).filter((m) => m.sourceVariant === "standard");
      expect(fitting.length, w.id).toBeGreaterThan(10);
      // Sentinels' glaives (Deconstructor) have no stance slot.
      if (w.slot === "melee" && w.companion !== "robotic")
        expect(
          fitting.some((m) => m.category === "stance"),
          w.id,
        ).toBe(true);
    }
  });

  it("references only weapons that exist", () => {
    for (const m of weaponMods) {
      if (m.compatibility.kind !== "rule") continue;
      for (const id of m.compatibility.weaponIds ?? []) {
        expect(getWeapon(id), `${m.id} → ${id}`).toBeDefined();
      }
    }
  });

  it("has a regular and a Tauforged shard of every color, with the same effects", () => {
    for (const color of SHARD_COLORS) {
      const pair = shards.filter((s) => s.color === color);
      expect(pair.map((s) => s.tauforged).sort(), color).toEqual([false, true]);
      const [a, b] = pair.map((s) => s.effects.map((e) => e.id));
      expect(a).toEqual(b);
    }
  });

  it("records source, licence and raw snapshot hashes", () => {
    expect(manifest.source.license).toMatch(/MIT/);
    expect(manifest.source.attribution).toMatch(/WFCD/);
    expect(manifest.rawSnapshot?.length).toBeGreaterThan(0);
  });
});

// Known facts, checked on the wiki (Sentinel, Kavat and Beast Claws Mods pages, 2026-12-18).
describe("companion facts", () => {
  const modIds = (id: string) => getModsForCompanion(getCompanion(id)!).map((m) => m.id);
  const weaponModIds = (id: string) => getModsForWeapon(getWeapon(id)!).map((m) => m.id);

  it("has sentinels and fixed-stat beasts, but not Hounds or MOAs yet", () => {
    expect(getCompanion("helios-prime")).toMatchObject({
      class: "robotic",
      type: "Sentinel",
      statsGrowWithRank: true,
      stats: { health: 700, shield: 300, armor: 100 },
      weaponId: null,
    });
    expect(getCompanion("smeeta-kavat")).toMatchObject({
      class: "beast",
      type: "Kavat",
      statsGrowWithRank: false,
      weaponId: "smeeta-claws",
    });
    expect(getCompanion("wyrm-prime")).toBeDefined();
    expect(companions.some((c) => /Hound|Moa/.test(c.name))).toBe(false);
    for (const c of companions.filter((c) => c.class === "beast")) {
      expect(getWeapon(c.weaponId!)?.companion, c.id).toBe("beast");
    }
  });

  it("gives each companion its own precepts and the right shared mods", () => {
    expect(modIds("smeeta-kavat")).toEqual(expect.arrayContaining(["charm", "mischief", "fetch"]));
    expect(modIds("helios-prime")).toEqual(
      expect.arrayContaining(["investigator", "vacuum", "regen"]),
    );
    expect(modIds("helios")).toContain("investigator");
    expect(modIds("prisma-shade")).toContain("ghost");
    expect(modIds("helios-prime")).not.toContain("charm");
    expect(modIds("smeeta-kavat")).not.toContain("vacuum");
    // Link mods aren't for sentinels; Enhanced Vitality is for everyone.
    expect(modIds("helios-prime")).not.toContain("link-vitality");
    expect(modIds("helios-prime")).toContain("enhanced-vitality");
    expect(modIds("smeeta-kavat")).toContain("link-vitality");
    const precepts = companionMods.filter((m) => m.isPrecept).map((m) => m.id);
    expect(precepts).toEqual(expect.arrayContaining(["vacuum", "charm", "fetch"]));
    expect(precepts).not.toContain("enhanced-vitality");
    const clashes = companionMods.find((m) => m.id === "link-vitality")!.incompatibleModIds;
    expect(clashes).toContain("enhanced-vitality");
  });

  it("mods sentinel weapons by type, and beast claws only with claw mods", () => {
    expect(getWeapon("sweeper-prime")).toMatchObject({ slot: "primary", type: "shotgun" });
    expect(weaponModIds("sweeper-prime")).toContain("point-blank");
    expect(weaponModIds("laser-rifle")).toContain("serration");
    expect(weaponModIds("deconstructor-prime")).toContain("organ-shatter");
    expect(getArcanesForWeapon(getWeapon("laser-rifle")!)).toEqual([]);
    expect(weaponModIds("smeeta-claws")).toEqual(
      expect.arrayContaining(["maul", "bite", "swipe", "assassin-posture"]),
    );
    expect(weaponModIds("smeeta-claws")).not.toContain("organ-shatter");
    expect(weaponModIds("chesa-claws")).not.toContain("swipe");
    expect(weaponModIds("nikana-prime")).not.toContain("maul");
  });
});

// Known facts, checked in game and on the wiki. If one fails, the data or a rule changed.
describe("weapon facts", () => {
  const modIds = (weaponId: string) => getModsForWeapon(getWeapon(weaponId)!).map((m) => m.id);

  it("has Soma Prime's arsenal numbers", () => {
    expect(getWeapon("soma-prime")).toMatchObject({
      slot: "primary",
      type: "rifle",
      maxRank: 30,
      stats: {
        totalDamage: 12,
        criticalChance: 0.3,
        criticalMultiplier: 3,
        statusChance: 0.1,
        fireRate: 15,
        magazineSize: 200,
        reloadTime: 3,
      },
    });
  });

  it("gives rifle mods to rifles, bows, snipers and launchers, not shotguns", () => {
    for (const id of ["soma-prime", "paris-prime", "rubico-prime", "tonkor", "zhuge-prime"]) {
      expect(modIds(id), id).toContain("serration");
    }
    expect(modIds("hek")).not.toContain("serration");
    expect(modIds("hek")).toContain("point-blank");
  });

  it("matches stances, glaive mods and weapon augments", () => {
    expect(modIds("nikana-prime")).toContain("blind-justice");
    expect(modIds("skana")).not.toContain("blind-justice");
    expect(modIds("glaive-prime")).toContain("power-throw");
    expect(modIds("soma-prime")).toContain("hata-satya");
    expect(modIds("soma")).not.toContain("hata-satya");
    expect(modIds("detron")).toContain("thermagnetic-shells");
    expect(modIds("grimoire")).toContain("fass-canticle");
    expect(getSpecificWeaponMods(getWeapon("burston-prime")!).map((m) => m.id)).toEqual(
      expect.arrayContaining(["triple-tap", "gilded-truth"]),
    );
  });

  it("gives bow arcanes only to bows and melee arcanes only to melee", () => {
    const arcanesOf = (id: string) => getArcanesForWeapon(getWeapon(id)!);
    expect(arcanesOf("nikana-prime").every((a) => a.slot === "melee")).toBe(true);
    expect(arcanesOf("soma-prime").map((a) => a.id)).not.toContain("shotgun-chipflip");
    expect(arcanesOf("hek").map((a) => a.id)).toContain("shotgun-chipflip");
    const bowOnly = weaponArcanes.filter((a) => a.weaponTypes?.includes("bow"));
    expect(bowOnly.length).toBeGreaterThan(0);
    for (const a of bowOnly) {
      expect(arcanesOf("paris-prime")).toContainEqual(a);
      expect(arcanesOf("soma-prime")).not.toContainEqual(a);
    }
  });

  it("knows which weapon mods can't be equipped together", () => {
    const clashes = (id: string) => weaponMods.find((m) => m.id === id)!.incompatibleModIds;
    expect(clashes("critical-delay")).toContain("point-strike");
    expect(clashes("point-strike")).toContain("critical-delay");
    expect(clashes("galvanized-chamber")).toContain("split-chamber");
    expect(clashes("amalgam-serration")).toContain("serration");
    expect(clashes("primed-bane-of-grineer")).toContain("bane-of-grineer");
    expect(clashes("serration")).not.toContain("split-chamber");
  });

  it("groups weapon variants by family", () => {
    expect(getWeaponVariants(getWeapon("soma")!).map((w) => w.id)).toContain("soma-prime");
  });
});

describe("lookups", () => {
  it("finds variants in the same family", () => {
    const anyPrime = warframes.find((w) => w.variant === "prime")!;
    const variants = getVariants(anyPrime);
    expect(variants.every((v) => v.familyId === anyPrime.familyId)).toBe(true);
    expect(variants).not.toContainEqual(anyPrime);
  });

  it("returns family-specific mods for every variant", () => {
    const specific = mods.find((m) => m.compatibility.kind === "warframe-specific")!;
    if (specific.compatibility.kind !== "warframe-specific") throw new Error("unreachable");
    for (const id of specific.compatibility.warframeIds) {
      expect(getSpecificMods(getWarframe(id)!)).toContainEqual(specific);
    }
  });
});
