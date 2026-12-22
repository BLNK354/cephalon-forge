import { describe, expect, it } from "vitest";
import {
  arcanes,
  archwingMods,
  archwings,
  companionMods,
  companionParts,
  companions,
  manifest,
  mods,
  necramechMods,
  necramechs,
  shards,
  warframes,
  weaponArcanes,
  weaponParts,
  weaponMods,
  weapons,
} from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  auraWeaponEffects,
  calculateWeaponBuild,
  companionCanCarry,
  createArchwingConfiguration,
  createNecramechConfiguration,
  createCompanionConfiguration,
  createConfiguration,
  createWeaponConfiguration,
  LOADOUT_GOAL_PLANS,
  makeLoadout,
  summarizeLoadout,
  type LoadoutCatalogs,
  type LoadoutInput,
  type LoadoutWeaponSlot,
} from "../src";

const catalogs: LoadoutCatalogs = {
  engine: {
    warframes: new Map(warframes.map((w) => [w.id, w])),
    mods: new Map(mods.map((m) => [m.id, m])),
    arcanes: new Map(arcanes.map((a) => [a.id, a])),
    shards: new Map(shards.map((s) => [s.id, s])),
  },
  archwing: {
    archwings: new Map(archwings.map((a) => [a.id, a])),
    archwingMods: new Map(archwingMods.map((m) => [m.id, m])),
  },
  necramech: {
    necramechs: new Map(necramechs.map((n) => [n.id, n])),
    necramechMods: new Map(necramechMods.map((m) => [m.id, m])),
  },
  weapon: {
    weapons: new Map(weapons.map((w) => [w.id, w])),
    weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
    weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
    weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
  },
  companion: {
    companions: new Map(companions.map((c) => [c.id, c])),
    companionMods: new Map(companionMods.map((m) => [m.id, m])),
    companionParts: new Map(companionParts.map((p) => [p.id, p])),
  },
};

const mod = (id: string) => catalogs.engine.mods.get(id)!;
const weapon = (id: string) => catalogs.weapon.weapons.get(id)!;
const companion = (id: string) => catalogs.companion.companions.get(id)!;
const v = manifest.version;

/** A configuration with `modId` at max rank in `slotId`. */
function withMod(config: BuildConfiguration, slotId: string, modId: string, rank: number) {
  return {
    ...config,
    slots: config.slots.map((s) => (s.slotId === slotId ? { ...s, modId, rank } : s)),
  };
}

const saryn = (aura: string | null) => {
  const base = createConfiguration(catalogs.engine.warframes.get("saryn-prime")!);
  return {
    warframeId: "saryn-prime",
    configuration: aura ? withMod(base, "aura-1", aura, 5) : base,
  };
};

const gun = (slot: LoadoutWeaponSlot, id: string) => ({
  slot,
  weaponId: id,
  configuration: createWeaponConfiguration(weapon(id)),
});

describe("auras on weapons", () => {
  it("reach the weapons their pages name, and never companion weapons", () => {
    const gives = (auraId: string, weaponId: string) =>
      auraWeaponEffects(mod(auraId), 5, weapon(weaponId)).effects.map((e) => [
        e.kind === "stat" ? e.stat : e.kind,
        e.value,
      ]);
    expect(gives("rifle-amp", "braton-prime")).toEqual([["damage", 0.27]]);
    // Rifle Amp: also bows and sniper rifles, not shotguns.
    expect(gives("rifle-amp", "paris-prime")).toEqual([["damage", 0.27]]);
    expect(gives("rifle-amp", "rubico-prime")).toEqual([["damage", 0.27]]);
    expect(gives("rifle-amp", "hek")).toEqual([]);
    expect(gives("shotgun-amp", "hek")).toEqual([["damage", 0.18]]);
    // Dead Eye: sniper rifles only.
    expect(gives("dead-eye", "rubico-prime")).toEqual([["damage", 0.525]]);
    expect(gives("dead-eye", "paris-prime")).toEqual([]);
    expect(gives("pistol-amp", "lex-prime")).toEqual([["damage", 0.27]]);
    expect(gives("steel-charge", "orthos-prime")).toEqual([["damage", 0.6]]);
    expect(gives("steel-charge", "braton-prime")).toEqual([]);
    expect(gives("elemental-focus", "orthos-prime")).toEqual([["statusChance", 0.12]]);
    expect(gives("rifle-amp", "artax")).toEqual([]);
    expect(gives("corrosive-projection", "braton-prime")).toEqual([]);
  });

  it("add to base damage like Serration (Rifle Amp page formula)", () => {
    const braton = weapon("braton-prime");
    const configuration = withMod(createWeaponConfiguration(braton), "mod-1", "serration", 10);
    const input = { weaponId: braton.id, gameDataVersion: v, configuration };
    const plain = calculateWeaponBuild(input, catalogs.weapon);
    const amped = calculateWeaponBuild(
      { ...input, aura: auraWeaponEffects(mod("rifle-amp"), 5, braton) },
      catalogs.weapon,
    );
    // Base × (1 + 1.65) against Base × (1 + 1.65 + 0.27).
    expect(amped.stats.totalDamage / plain.stats.totalDamage).toBeCloseTo(2.92 / 2.65, 2);
    expect(
      amped.coverage.some((c) => c.sourceKind === "aura" && c.sourceName === "Rifle Amp"),
    ).toBe(true);
    expect(amped.rules.some((r) => r.ruleId === "aura-weapon-bonus")).toBe(true);
  });
});

describe("loadout summaries", () => {
  const summary = (input: Omit<LoadoutInput, "gameDataVersion">) =>
    summarizeLoadout({ gameDataVersion: v, ...input }, catalogs);
  const noteIds = (input: Omit<LoadoutInput, "gameDataVersion">) =>
    summary(input).notes.map((n) => n.id);

  it("shows each weapon with and without the aura", () => {
    const s = summary({
      warframe: saryn("rifle-amp"),
      weapons: [gun("primary", "braton-prime"), gun("melee", "orthos-prime")],
    });
    expect(s.auras).toEqual([{ id: "rifle-amp", name: "Rifle Amp", rank: 5 }]);
    const [braton, orthos] = s.weapons;
    expect(braton!.auraEffects).toEqual(["Squad receives +27% Rifle Damage"]);
    expect(braton!.with.averageShot / braton!.without.averageShot).toBeCloseTo(1.27, 2);
    expect(orthos!.auraEffects).toEqual([]);
    expect(orthos!.with).toEqual(orthos!.without);
  });

  it("notes how each weapon leans and the damage types nobody deals", () => {
    const s = summary({ weapons: [gun("primary", "braton-prime")] });
    const lean = s.notes.find((n) => n.id === "lean-primary")!;
    expect(lean.text).toMatch(/^Braton Prime leans on /);
    expect(lean.reason).toMatch(/critical chance .* status chance per shot/);
    const types = s.notes.find((n) => n.id === "damage-types")!;
    expect(types.text).toContain("Viral");
    expect(types.text).not.toContain("Puncture");
  });

  it("notes an aura that raises no weapon here", () => {
    expect(
      noteIds({ warframe: saryn("shotgun-amp"), weapons: [gun("primary", "braton-prime")] }),
    ).toContain("aura-unused-shotgun-amp");
    expect(
      noteIds({ warframe: saryn("shotgun-amp"), weapons: [gun("primary", "hek")] }),
    ).not.toContain("aura-unused-shotgun-amp");
  });

  it("notes companion pieces that don't fit together", () => {
    const carrier = createCompanionConfiguration(companion("carrier-prime"));
    const assault = {
      companionId: "carrier-prime",
      configuration: withMod(carrier, "mod-1", "assault-mode", 5),
    };
    // A sentinel weapon that won't attack, then Assault Mode with nothing to attack with.
    expect(
      noteIds({
        companion: { companionId: "carrier-prime", configuration: carrier },
        weapons: [gun("companionWeapon", "vulklok")],
      }),
    ).toContain("sentinel-no-attack");
    expect(
      noteIds({ companion: assault, weapons: [gun("companionWeapon", "vulklok")] }),
    ).not.toContain("sentinel-no-attack");
    expect(noteIds({ companion: assault, weapons: [] })).toContain("needs-weapon-assault-mode");
    // A Kavat with a sentinel weapon, and a weapon with nobody to carry it.
    const kavat = createCompanionConfiguration(companion("adarza-kavat"));
    expect(
      noteIds({
        companion: { companionId: "adarza-kavat", configuration: kavat },
        weapons: [gun("companionWeapon", "vulklok")],
      }),
    ).toContain("weapon-mismatch");
    expect(noteIds({ weapons: [gun("companionWeapon", "vulklok")] })).toContain(
      "weapon-without-companion",
    );
  });

  it("knows which weapons a companion carries", () => {
    expect(companionCanCarry(companion("adarza-kavat"), weapon("adarza-claws"))).toBe(true);
    expect(companionCanCarry(companion("adarza-kavat"), weapon("vulklok"))).toBe(false);
    expect(companionCanCarry(companion("carrier-prime"), weapon("vulklok"))).toBe(true);
  });
});

describe("makeLoadout", () => {
  it("makes each piece for the loadout goal's own goal, and every piece is valid", () => {
    const made = makeLoadout(
      {
        warframe: "saryn-prime",
        primary: "braton-prime",
        secondary: "lex-prime",
        melee: "orthos-prime",
        companion: "carrier-prime",
        companionWeapon: "vulklok",
      },
      catalogs,
      "survival",
      v,
      { maxForma: 3 },
    );
    expect(made.skipped).toEqual([]);
    expect(made.pieces.map((p) => [p.slot, p.goal])).toEqual([
      ["warframe", "tank"],
      ["primary", "sustained"],
      ["secondary", "sustained"],
      ["melee", "sustained"],
      ["companionWeapon", "sustained"],
      ["companion", "survival"],
    ]);
    for (const p of made.pieces) {
      expect(p.valid, p.slot).toBe(true);
      expect(p.forma).toBeLessThanOrEqual(3);
      expect(p.configuration.slots.some((s) => s.modId)).toBe(true);
      expect(p.why).toBe(
        p.slot === "warframe"
          ? LOADOUT_GOAL_PLANS.survival.why.warframe
          : p.slot === "companion"
            ? LOADOUT_GOAL_PLANS.survival.why.companion
            : LOADOUT_GOAL_PLANS.survival.why.weapons,
      );
    }
  });

  it("skips items that don't fit their slot", () => {
    const made = makeLoadout(
      { primary: "vulklok", companionWeapon: "braton-prime", warframe: "nope" },
      catalogs,
      "general",
      v,
      { maxForma: 0 },
    );
    expect(made.pieces).toEqual([]);
    expect(made.skipped.map((s) => s.slot)).toEqual(["warframe", "primary", "companionWeapon"]);
  });

  it("makes the Archwing, its arch weapons and the heavy weapon", () => {
    const made = makeLoadout(
      {
        heavyWeapon: "kuva-ayanga",
        archwing: "amesha",
        archGun: "imperator-vandal",
        archMelee: "kaszas",
      },
      catalogs,
      "ability-damage",
      v,
      { maxForma: 2 },
    );
    expect(made.skipped).toEqual([]);
    expect(made.pieces.map((p) => [p.slot, p.kind, p.goal])).toEqual([
      ["heavyWeapon", "arch-gun", "comfort"],
      ["archGun", "arch-gun", "comfort"],
      ["archMelee", "arch-melee", "comfort"],
      ["archwing", "archwing", "abilities"],
    ]);
    for (const p of made.pieces) {
      expect(p.valid, p.slot).toBe(true);
      expect(p.forma).toBeLessThanOrEqual(2);
    }
    const archwing = made.pieces.find((p) => p.slot === "archwing")!;
    const mods = archwing.configuration.slots.map((s) => s.modId);
    expect(mods).toContain("primed-morphic-transformer");
    expect(mods).toContain("system-reroute");
  });

  it("puts arch-guns only in arch-gun slots, and arch-melee only in its own", () => {
    const made = makeLoadout(
      {
        primary: "imperator",
        heavyWeapon: "braton-prime",
        archMelee: "imperator",
        archwing: "nope",
      },
      catalogs,
      "general",
      v,
      { maxForma: 0 },
    );
    expect(made.pieces).toEqual([]);
    expect(made.skipped.map((s) => s.slot)).toEqual([
      "primary",
      "heavyWeapon",
      "archMelee",
      "archwing",
    ]);
  });
});

describe("arch weapons in loadout summaries", () => {
  it("counts an arch-gun's heavy weapon stats in the heavy weapon slot only", () => {
    const summary = summarizeLoadout(
      {
        gameDataVersion: v,
        weapons: [gun("heavyWeapon", "imperator"), gun("archGun", "imperator")],
      },
      catalogs,
    );
    const [heavy, space] = summary.weapons;
    const w = weapon("imperator");
    expect(heavy!.without.averageShot).not.toBe(space!.without.averageShot);
    expect(space!.without.averageShot).toBeGreaterThan(0);
    expect(w.atmosphere).not.toBeNull();
    // Arch weapons don't count toward the damage types the main weapons deal.
    expect(summary.notes.find((n) => n.id === "damage-types")).toBeUndefined();
    expect(summary.notes.map((n) => n.id)).toContain("arch-weapons-without-archwing");
  });

  it("notes an Archwing with no arch weapons", () => {
    const summary = summarizeLoadout(
      {
        gameDataVersion: v,
        weapons: [],
        archwing: {
          archwingId: "odonata",
          configuration: createArchwingConfiguration(archwings.find((a) => a.id === "odonata")!),
        },
      },
      catalogs,
    );
    expect(summary.notes.map((n) => n.id)).toEqual(["archwing-without-weapons"]);
  });

  it("makes a Necramech for the goal, and notes it has no arch-gun without a heavy weapon", () => {
    const made = makeLoadout({ necramech: "voidrig" }, catalogs, "ability-damage", v, {
      maxForma: 4,
    });
    expect(made.skipped).toEqual([]);
    const [piece] = made.pieces;
    expect(piece).toMatchObject({ slot: "necramech", kind: "necramech", goal: "abilities" });
    expect(piece!.valid).toBe(true);
    expect(piece!.configuration.slots.map((s) => s.modId)).toContain("necramech-intensify");
    expect(makeLoadout({ necramech: "amesha" }, catalogs, "general", v, { maxForma: 0 })).toEqual({
      pieces: [],
      skipped: [{ slot: "necramech", itemId: "amesha", reason: "Not a Necramech." }],
    });

    const necramech = {
      necramechId: "voidrig",
      configuration: createNecramechConfiguration(necramechs.find((n) => n.id === "voidrig")!),
    };
    const alone = summarizeLoadout({ gameDataVersion: v, weapons: [], necramech }, catalogs);
    expect(alone.notes.map((n) => n.id)).toEqual(["necramech-without-gun"]);
    const imperator = weapon("imperator");
    const armed = summarizeLoadout(
      {
        gameDataVersion: v,
        weapons: [
          {
            slot: "heavyWeapon",
            weaponId: "imperator",
            configuration: createWeaponConfiguration(imperator),
          },
        ],
        necramech,
      },
      catalogs,
    );
    expect(armed.notes.map((n) => n.id)).not.toContain("necramech-without-gun");
  });
});
