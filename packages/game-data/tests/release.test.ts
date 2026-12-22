import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AbilityListSchema,
  ArcaneListSchema,
  ArchwingListSchema,
  ArchwingModListSchema,
  NecramechListSchema,
  NecramechModListSchema,
  KDriveListSchema,
  KDriveModListSchema,
  KDrivePartListSchema,
  AmpPartListSchema,
  FocusSchoolListSchema,
  OperatorArcaneListSchema,
  PlexusModListSchema,
  RailjackArmamentListSchema,
  RailjackComponentListSchema,
  RailjackListSchema,
  CompanionListSchema,
  CompanionModListSchema,
  CompanionPartListSchema,
  GameDataManifestSchema,
  ModListSchema,
  SHARD_COLORS,
  ShardListSchema,
  WarframeListSchema,
  WeaponArcaneListSchema,
  WeaponPartListSchema,
  WeaponListSchema,
  WeaponModListSchema,
} from "@cephalon-forge/shared";
import { currentRelease } from "../src/current.generated";
import {
  abilities,
  arcanes,
  archwingMods,
  archwings,
  getArchwing,
  getModsForArchwing,
  getModsForNecramech,
  getNecramech,
  necramechMods,
  necramechs,
  getKDrive,
  getModsForKDrive,
  kdriveMods,
  kdriveParts,
  kdrives,
  ampParts,
  focusSchools,
  getAmpPrism,
  operatorArcanes,
  getRailjack,
  plexusMods,
  railjackArmaments,
  railjackComponents,
  railjacks,
  companionMods,
  companionParts,
  companions,
  getArcanesForWeapon,
  getCompanion,
  getModsForCompanion,
  getPartsForCompanion,
  getPartsForWeapon,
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
  weaponParts,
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
    expect(WeaponPartListSchema.safeParse(currentRelease.weaponParts).success).toBe(true);
    expect(CompanionListSchema.safeParse(currentRelease.companions).success).toBe(true);
    expect(CompanionModListSchema.safeParse(currentRelease.companionMods).success).toBe(true);
    expect(CompanionPartListSchema.safeParse(currentRelease.companionParts).success).toBe(true);
    expect(ArchwingListSchema.safeParse(currentRelease.archwings).success).toBe(true);
    expect(ArchwingModListSchema.safeParse(currentRelease.archwingMods).success).toBe(true);
    expect(NecramechListSchema.safeParse(currentRelease.necramechs).success).toBe(true);
    expect(NecramechModListSchema.safeParse(currentRelease.necramechMods).success).toBe(true);
    expect(KDriveListSchema.safeParse(currentRelease.kdrives).success).toBe(true);
    expect(KDrivePartListSchema.safeParse(currentRelease.kdriveParts).success).toBe(true);
    expect(KDriveModListSchema.safeParse(currentRelease.kdriveMods).success).toBe(true);
    expect(AmpPartListSchema.safeParse(currentRelease.ampParts).success).toBe(true);
    expect(OperatorArcaneListSchema.safeParse(currentRelease.operatorArcanes).success).toBe(true);
    expect(FocusSchoolListSchema.safeParse(currentRelease.focusSchools).success).toBe(true);
    expect(RailjackListSchema.safeParse(currentRelease.railjacks).success).toBe(true);
    expect(RailjackComponentListSchema.safeParse(currentRelease.railjackComponents).success).toBe(
      true,
    );
    expect(RailjackArmamentListSchema.safeParse(currentRelease.railjackArmaments).success).toBe(
      true,
    );
    expect(PlexusModListSchema.safeParse(currentRelease.plexusMods).success).toBe(true);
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
      weaponParts: weaponParts.length,
      companions: companions.length,
      companionMods: companionMods.length,
      companionParts: companionParts.length,
      archwings: archwings.length,
      archwingMods: archwingMods.length,
      necramechs: necramechs.length,
      necramechMods: necramechMods.length,
      kdrives: kdrives.length,
      kdriveParts: kdriveParts.length,
      kdriveMods: kdriveMods.length,
      ampParts: ampParts.length,
      operatorArcanes: operatorArcanes.length,
      focusSchools: focusSchools.length,
      railjacks: railjacks.length,
      railjackComponents: railjackComponents.length,
      railjackArmaments: railjackArmaments.length,
      plexusMods: plexusMods.length,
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
      weaponParts,
      companions,
      companionMods,
      companionParts,
      archwings,
      archwingMods,
      necramechs,
      necramechMods,
      kdrives,
      kdriveParts,
      kdriveMods,
      ampParts,
      operatorArcanes,
      railjacks,
      railjackComponents,
      railjackArmaments,
      plexusMods,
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
describe("Archwing facts", () => {
  it("has the five Archwings with their rank 30 values from the wiki's Update 34 notes", () => {
    expect(archwings.map((a) => a.id).sort()).toEqual([
      "amesha",
      "elytron",
      "itzal",
      "odonata",
      "odonata-prime",
    ]);
    // https://wiki.warframe.com/w/Archwing, Update 34: base and max rank values.
    expect(getArchwing("amesha")).toMatchObject({
      baseStats: { health: 650, shield: 220, armor: 195, energy: 220 },
      rank30Stats: { health: 900, shield: 420, energy: 270 },
    });
    expect(getArchwing("elytron")?.rank30Stats).toEqual({ health: 1015, shield: 945, energy: 170 });
    expect(getArchwing("itzal")?.rank30Stats).toEqual({ health: 450, shield: 420, energy: 270 });
    expect(getArchwing("odonata")?.rank30Stats).toEqual({ health: 675, shield: 630, energy: 135 });
    expect(getArchwing("odonata-prime")?.rank30Stats).toEqual({
      health: 900,
      shield: 840,
      energy: 135,
    });
    expect(getArchwing("odonata")?.abilities.map((a) => a.name)).toEqual([
      "Energy Shell",
      "Disarray",
      "Seeking Fire",
      "Repel",
    ]);
  });

  it("gives every Archwing the shared mods and only its own augments", () => {
    const ids = (id: string) => getModsForArchwing(getArchwing(id)!).map((m) => m.id);
    for (const a of archwings) expect(ids(a.id)).toContain("morphic-transformer");
    expect(ids("odonata")).toContain("energy-field");
    expect(ids("odonata-prime")).toContain("energy-field");
    expect(ids("amesha")).not.toContain("energy-field");
    expect(ids("elytron")).toContain("afterburner");
  });

  it("has both Necramechs with their max rank values from the wiki's Update 34 notes", () => {
    // https://wiki.warframe.com/w/Necramech, Update 34: base and max rank values.
    expect(necramechs.map((n) => n.id)).toEqual(["bonewidow", "voidrig"]);
    expect(getNecramech("bonewidow")).toMatchObject({
      maxRank: 40,
      baseStats: { health: 1880, shield: 430, armor: 480, energy: 175 },
      rank30Stats: { health: 2880, shield: 630, energy: 225 },
    });
    expect(getNecramech("voidrig")).toMatchObject({
      baseStats: { health: 1400, shield: 850, armor: 385, energy: 175 },
      rank30Stats: { health: 2400, shield: 1050, energy: 225 },
    });
    // Necramechs are no longer dropped as Warframes, and their mods aren't Warframe mods.
    expect(getWarframe("voidrig")).toBeUndefined();
    expect(mods.some((m) => m.name.startsWith("Necramech "))).toBe(false);
  });

  it("gives every Necramech all 28 Necramech mods", () => {
    for (const n of necramechs) {
      const ids = getModsForNecramech(n).map((m) => m.id);
      expect(ids).toHaveLength(28);
      expect(ids).toContain("necramech-vitality");
    }
  });

  it("has one K-Drive per board, with the wiki's base stats, and every K-Drive mod", () => {
    // https://wiki.warframe.com/w/K-Drive: parts are cosmetic; every K-Drive has 18 speed,
    // 21 boost speed, 2.5 jump height and a 1.5 s jump charge.
    expect(kdrives.map((k) => k.id)).toEqual([
      "bad-baby",
      "feverspine",
      "flatbelly",
      "needlenose",
      "runway",
    ]);
    for (const k of kdrives) {
      expect(k.baseStats).toEqual({
        speed: 18,
        boostSpeed: 21,
        jumpHeight: 2.5,
        jumpChargeTime: 1.5,
      });
      expect(getModsForKDrive(k)).toHaveLength(23);
    }
    expect(getKDrive("runway")?.maxRank).toBe(30);
    const count = (part: string) => kdriveParts.filter((p) => p.part === part).length;
    expect([count("nose"), count("reactor"), count("jet"), count("board")]).toEqual([5, 5, 5, 0]);
    // K-Drive mods aren't Archwing mods.
    expect(archwingMods.some((m) => m.id === "extreme-velocity")).toBe(false);
  });

  it("has Amp parts, Operator and Amp arcanes, and the Focus schools", () => {
    const count = (part: string, mote = false) =>
      ampParts.filter((p) => p.part === part && p.mote === mote).length;
    expect([count("prism"), count("scaffold"), count("brace")]).toEqual([7, 7, 7]);
    expect([count("prism", true), count("scaffold", true), count("brace", true)]).toEqual([
      1, 1, 1,
    ]);
    expect(getAmpPrism("raplak-prism")?.fire).toMatchObject({ fireRate: 2, energyCost: 10 });
    expect(getAmpPrism("raplak-prism")?.fire?.attacks[0]?.damage).toEqual({ void: 3000 });
    expect(getAmpPrism("certus-brace")).toBeUndefined();
    expect(ampParts.find((p) => p.id === "lohrin-brace")?.bonus).toMatchObject({
      criticalChance: 0.12,
      statusChance: 0.12,
    });
    expect(ampParts.find((p) => p.id === "mote-scaffold")?.fire).toBeNull();
    const arcanes = (equips: string) => operatorArcanes.filter((a) => a.equips === equips);
    expect(arcanes("amp")).toHaveLength(13);
    expect(arcanes("operator")).toHaveLength(23);
    expect(operatorArcanes.find((a) => a.id === "virtuos-strike")?.maxRank).toBe(3);
    expect(focusSchools.map((s) => s.id)).toEqual([
      "madurai",
      "vazarin",
      "naramon",
      "unairu",
      "zenurik",
    ]);
    expect(focusSchools.flatMap((s) => s.nodes)).toHaveLength(105);
  });

  it("has the Railjack, its components, armaments and Plexus mods", () => {
    expect(getRailjack("railjack")?.baseStats).toEqual({
      shieldRechargeDelay: 5,
      speed: 150,
      boostMultiplier: 1.25,
      forgeCapacity: 200,
    });
    // Four kinds × (Mk 0 + three Mks of four houses).
    expect(railjackComponents).toHaveLength(4 * (1 + 3 * 4));
    const plating = railjackComponents.find((c) => c.id === "zetki-plating-mk-3");
    expect(plating?.stats).toEqual({
      hull: { min: 3600, max: 4800 },
      armor: { min: 2350, max: 2938 },
    });
    const slot = (s: string) => railjackArmaments.filter((a) => a.slot === s).length;
    expect([slot("turret"), slot("ordnance"), slot("artillery")]).toEqual([141, 12, 1]);
    expect(railjackArmaments.find((a) => a.id === "zetki-carcinnox-mk-iv")).toMatchObject({
      house: "zetki",
      mark: 4,
      family: "Carcinnox",
      damage: { puncture: 325, toxin: 439 },
      criticalChance: 0.16,
      fireRate: 15,
    });
    expect(railjackArmaments.find((a) => a.id === "tycho-seeker-mk-iii")).toMatchObject({
      damage: { blast: 39168 },
      ammo: 31,
      reloadTime: 5,
    });
    const group = (g: string) => plexusMods.filter((m) => m.group === g).length;
    expect([group("integrated"), group("aura"), group("battle"), group("tactical")]).toEqual([
      25, 5, 9, 10,
    ]);
    const hyperstrike = plexusMods.find((m) => m.id === "hyperstrike");
    expect(hyperstrike?.rankDescriptions?.[hyperstrike.maxRank]).toEqual(["+75% Turret Damage"]);
    expect(plexusMods.find((m) => m.id === "void-hole")?.abilityType).toBe("super");
  });

  it("has arch-guns with their heavy weapon stats, and arch-melee", () => {
    const archGuns = weapons.filter((w) => w.slot === "arch-gun");
    expect(archGuns).toHaveLength(20);
    expect(weapons.filter((w) => w.slot === "arch-melee")).toHaveLength(8);
    for (const w of archGuns) expect(w.atmosphere, w.id).not.toBeNull();
    for (const w of weapons.filter((w) => w.slot !== "arch-gun")) expect(w.atmosphere).toBeNull();
    // The wiki gives Corvas Prime the Corvas's internal name; the name match keeps them apart.
    expect(getWeapon("corvas-prime")?.polarities.normal).toEqual(["madurai", "madurai", "naramon"]);
    expect(getWeapon("imperator")?.atmosphere).toMatchObject({ className: "Rifle" });
    expect(getModsForWeapon(getWeapon("imperator")!).map((m) => m.id)).toContain(
      "rubedo-lined-barrel",
    );
    expect(getModsForWeapon(getWeapon("veritux")!).map((m) => m.id)).toContain("cutting-edge");
    expect(getModsForWeapon(getWeapon("veritux")!).map((m) => m.id)).not.toContain(
      "rubedo-lined-barrel",
    );
  });
});

describe("companion facts", () => {
  const modIds = (id: string) => getModsForCompanion(getCompanion(id)!).map((m) => m.id);
  const weaponModIds = (id: string) => getModsForWeapon(getWeapon(id)!).map((m) => m.id);

  it("has sentinels and fixed-stat beasts", () => {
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

  it("lists MOAs and Hounds by Model, with every part they're built from", () => {
    expect(getCompanion("para-moa")).toMatchObject({
      class: "robotic",
      type: "MOA",
      modular: "moa",
      stats: { health: 350, shield: 350, armor: 350 },
      polarities: ["penjaga", "penjaga", "penjaga", "penjaga"],
      weaponId: null,
    });
    expect(getCompanion("bhaira-hound")).toMatchObject({ modular: "hound", weaponId: "lacerten" });
    expect(companions.filter((c) => c.modular === "moa")).toHaveLength(4);
    expect(companions.filter((c) => c.modular === "hound")).toHaveLength(3);
    const kinds = (id: string) => getPartsForCompanion(getCompanion(id)!).map((p) => p.part);
    expect(kinds("para-moa").filter((k) => k === "gyro")).toHaveLength(8);
    expect(new Set(kinds("para-moa"))).toEqual(new Set(["core", "gyro", "bracket"]));
    expect(new Set(kinds("hec-hound"))).toEqual(new Set(["core", "bracket", "stabilizer"]));
    expect(companionParts).toHaveLength(26);
    // The wiki's numbers (as built; gilding doubles them).
    expect(companionParts.find((p) => p.id === "drex-core")?.statBonus).toEqual({
      health: 0.05,
      shield: 0.075,
      armor: 0.025,
    });
    expect(companionParts.find((p) => p.id === "garmr-core")?.baseStats).toEqual({
      health: 350,
      shield: 350,
      armor: 450,
    });
    expect(companionParts.find((p) => p.id === "tian-bracket")?.polarity).toBe("vazarin");
    expect(companionParts.find((p) => p.id === "zubb-bracket")?.preceptModId).toBe(
      "evasive-denial",
    );
  });

  it("builds Kitguns per Chamber and slot, and Zaws per Strike and hand", () => {
    const modular = weapons.filter((w) => w.modular);
    expect(modular.filter((w) => w.modular?.kind === "kitgun")).toHaveLength(12);
    expect(modular.filter((w) => w.modular?.kind === "zaw")).toHaveLength(22);
    expect(weaponParts).toHaveLength(56);
    // Catchmoon with Ramble and Arcroid (wiki: Module:Modular/data/kitgun).
    expect(getWeapon("catchmoon-secondary")).toMatchObject({
      slot: "secondary",
      type: "pistol",
      stats: {
        damage: { heat: 143, impact: 65 },
        fireRate: 2.5,
        criticalChance: 0.24,
        magazineSize: 9,
        reloadTime: 1.5,
      },
    });
    expect(getWeapon("tombfinger-primary")).toMatchObject({ type: "launcher", trigger: "Charge" });
    expect(getWeapon("balla-dagger")).toMatchObject({
      className: "Dagger",
      polarities: { stance: "madurai" },
      compatibilityTags: ["DAGGERS_STANCE"],
    });
    expect(getWeapon("cyath-polearm")?.stats.totalDamage).toBeCloseTo(244.08);
    const parts = (id: string) => getPartsForWeapon(getWeapon(id)!).map((p) => p.id);
    expect(parts("catchmoon-secondary")).toEqual(expect.arrayContaining(["gibber", "zip"]));
    expect(parts("catchmoon-secondary")).not.toContain("brash");
    expect(parts("balla-dagger")).toEqual(expect.arrayContaining(["korb", "jai"]));
    expect(parts("balla-dagger")).not.toContain("shtung");
    expect(parts("balla-staff")).toContain("shtung");
    // Stances follow the class; Zaw and Kitgun arcanes only fit their own kind.
    expect(getModsForWeapon(getWeapon("dehtat-rapier")!).some((m) => m.category === "stance")).toBe(
      true,
    );
    expect(getArcanesForWeapon(getWeapon("balla-dagger")!).map((a) => a.id)).toContain(
      "exodia-brave",
    );
    expect(getArcanesForWeapon(getWeapon("gaze-primary")!).map((a) => a.id)).toContain("pax-bolt");
    expect(getArcanesForWeapon(getWeapon("soma")!).map((a) => a.id)).not.toContain("pax-bolt");
  });

  it("gives MOAs and Hounds their own precepts, and Hound weapons melee mods", () => {
    expect(modIds("para-moa")).toEqual(
      expect.arrayContaining(["whiplash-mine", "hard-engage", "vacuum", "link-vitality"]),
    );
    expect(modIds("para-moa")).not.toContain("null-audit");
    expect(modIds("hec-hound")).toEqual(
      expect.arrayContaining(["null-audit", "aerial-prospectus"]),
    );
    expect(modIds("hec-hound")).not.toContain("whiplash-mine");
    expect(modIds("helios-prime")).not.toContain("whiplash-mine");
    expect(companionMods.find((m) => m.id === "hard-engage")).toMatchObject({
      isPrecept: true,
      exclusiveGroup: "moa-precept",
    });
    expect(getWeapon("akaten")).toMatchObject({ slot: "melee", companion: "robotic" });
    expect(getWeapon("akaten")?.compatibilityTags).toContain("HOUND_WEAPON");
    expect(weaponModIds("akaten")).toContain("reach");
    expect(weaponModIds("akaten")).not.toContain("blood-rush");
    expect(getWeapon("vulcax")).toMatchObject({ slot: "primary", companion: "robotic" });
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
