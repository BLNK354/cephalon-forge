import { z } from "zod";

/**
 * Normalized catalog schemas (master plan §8). These describe *our* stable
 * application data, produced by data-pipeline from a raw source snapshot.
 *
 * Catalog data says what exists. It deliberately carries no calculation
 * semantics: mod effects and drain-per-rank rules are separate, verified
 * calculation metadata (Milestones C/D).
 */

const Id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "ids are lowercase kebab-case")
  .max(128);

/**
 * Polarity values exactly as the source reports them. Kept as strings because
 * the source includes values whose in-game meaning we haven't verified yet
 * (e.g. "aura", "universal"). The pipeline reports values outside KNOWN_POLARITIES.
 */
export const PolaritySchema = z.string().min(1).max(32);

export const KNOWN_POLARITIES = [
  "madurai",
  "naramon",
  "vazarin",
  "zenurik",
  "unairu",
  "penjaga",
  "umbra",
  "universal",
  "aura",
] as const;

/** Where a record came from, so every value can be traced back. */
export const SourceRefSchema = z.object({
  dataset: z.string().min(1),
  uniqueName: z.string().min(1),
});

export const WarframeVariantSchema = z.enum(["normal", "prime", "umbra"]);

export const WarframeSchema = z.object({
  id: Id,
  name: z.string().min(1),
  /** Groups variants: "Saryn", "Saryn Prime" → "saryn". */
  familyId: Id,
  familyName: z.string().min(1),
  variant: WarframeVariantSchema,
  description: z.string(),
  passiveDescription: z.string().nullable(),

  /** Values as reported by the source. Rank/level semantics not yet verified. */
  baseStats: z.object({
    health: z.number().nonnegative(),
    shields: z.number().nonnegative(),
    armor: z.number().nonnegative(),
    energy: z.number().nonnegative(),
    sprintSpeed: z.number().positive(),
  }),

  masteryRequirement: z.number().int().nonnegative(),
  /** Ability ids in the order the source lists them. */
  abilityIds: z.array(Id).min(1),

  /**
   * Pre-installed polarities as reported. `normal` is an unordered list: the
   * source doesn't say which slot each polarity sits on.
   */
  polarities: z.object({
    aura: z.array(PolaritySchema),
    exilus: PolaritySchema.nullable(),
    normal: z.array(PolaritySchema),
  }),

  isPrime: z.boolean(),
  vaulted: z.boolean().nullable(),
  releaseDate: z.string().nullable(),
  introducedIn: z.string().nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

export const AbilitySchema = z.object({
  id: Id,
  name: z.string().min(1),
  /** Description with the source's colour/markup tags removed. */
  description: z.string(),
  source: SourceRefSchema,
});

export const ModCompatibilitySchema = z.discriminatedUnion("kind", [
  /** Fits any Warframe (source compatName "WARFRAME"). */
  z.object({ kind: z.literal("any-warframe") }),
  /** Aura slot mod (source compatName "AURA"). */
  z.object({ kind: z.literal("aura") }),
  /** Only for one Warframe or family (augments etc.). */
  z.object({
    kind: z.literal("warframe-specific"),
    warframeIds: z.array(Id).min(1),
  }),
  /** Source target we couldn't map to a Warframe. Kept, flagged, not usable yet. */
  z.object({ kind: z.literal("unresolved"), sourceTarget: z.string() }),
]);

/** Variant tag derived from the source path (e.g. Flawed/Primed-style or Conclave copies). */
export const ModSourceVariantSchema = z.enum([
  "standard",
  "beginner",
  "intermediate",
  "expert",
  "pvp",
  "other",
]);

export const ModSchema = z.object({
  id: Id,
  name: z.string().min(1),
  polarity: PolaritySchema,
  rarity: z.string().min(1),
  /** Drain at rank 0 as reported. Per-rank drain is a calculation rule (Milestone C). */
  baseDrain: z.number().int(),
  maxRank: z.number().int().nonnegative(),
  compatibility: ModCompatibilitySchema,
  sourceVariant: ModSourceVariantSchema,
  /** Display text per rank (index = rank). Not machine-readable effects. */
  rankDescriptions: z.array(z.array(z.string())).nullable(),
  /** Raw source flags, kept for review. `isAugment` is known to be unreliable. */
  sourceFlags: z.object({
    isExilus: z.boolean(),
    isUtility: z.boolean(),
    isAugment: z.boolean(),
    excludeFromCodex: z.boolean(),
  }),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** A Warframe arcane. Weapon, Operator and Amp arcanes aren't in the catalog yet. */
export const ArcaneSchema = z.object({
  id: Id,
  name: z.string().min(1),
  rarity: z.string().min(1),
  maxRank: z.number().int().nonnegative(),
  /** Display text per rank (index = rank). Not machine-readable effects. */
  rankDescriptions: z.array(z.array(z.string()).min(1)).min(1),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

export const SHARD_COLORS = ["crimson", "amber", "azure", "topaz", "violet", "emerald"] as const;

/** One of the bonuses a player can choose when socketing a shard. */
export const ShardEffectSchema = z.object({
  id: Id,
  text: z.string().min(1),
  uniqueName: z.string().min(1),
});

/** An Archon Shard. Tauforged shards are their own records with their own effect text. */
export const ShardSchema = z.object({
  id: Id,
  name: z.string().min(1),
  color: z.enum(SHARD_COLORS),
  tauforged: z.boolean(),
  effects: z.array(ShardEffectSchema).min(1),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/**
 * Weapon slots: the three a Warframe carries, and an Archwing's arch-gun and arch-melee. An
 * arch-gun is also the heavy weapon used in normal missions (its "atmosphere" stats).
 */
export const WEAPON_SLOTS = ["primary", "secondary", "melee", "arch-gun", "arch-melee"] as const;

/** Slots whose weapons swing rather than shoot. */
export const MELEE_WEAPON_SLOTS = ["melee", "arch-melee"] as const;
/** An Archwing's weapons. */
export const ARCH_WEAPON_SLOTS = ["arch-gun", "arch-melee"] as const;

/**
 * The game's own weapon types, as DE's data reports them (via the source's `type`).
 * Generic mods ("Rifle", "Bow", "Shotgun") fit by these, so crossbows such as Zhuge,
 * which the game types as rifles, take rifle mods.
 */
export const WEAPON_TYPES = [
  "rifle",
  "shotgun",
  "bow",
  "sniper",
  "launcher",
  "pistol",
  "dual-pistols",
  "throwing",
  "melee",
  "arch-gun",
  "arch-melee",
] as const;

export const DAMAGE_TYPES = [
  "impact",
  "puncture",
  "slash",
  "heat",
  "cold",
  "electricity",
  "toxin",
  "blast",
  "radiation",
  "gas",
  "magnetic",
  "viral",
  "corrosive",
  "void",
  "tau",
] as const;

/** Damage per type. Types the attack doesn't deal are left out. */
export const DamageSchema = z.partialRecord(z.enum(DAMAGE_TYPES), z.number().positive());

/** One of a weapon's attacks (normal fire, alt fire, explosion, Incarnon form…). */
export const WeaponAttackSchema = z.object({
  name: z.string().min(1),
  damage: DamageSchema,
  criticalChance: z.number().nonnegative(),
  criticalMultiplier: z.number().nonnegative(),
  statusChance: z.number().nonnegative(),
  /** Shots (or swings) per second. */
  fireRate: z.number().nonnegative(),
  shotType: z.string().nullable(),
  chargeTime: z.number().nonnegative().nullable(),
});

/** A weapon's main attack as the arsenal shows it at rank 0 with no mods. */
export const WeaponStatsSchema = z.object({
  damage: DamageSchema,
  totalDamage: z.number().nonnegative(),
  criticalChance: z.number().nonnegative(),
  criticalMultiplier: z.number().nonnegative(),
  statusChance: z.number().nonnegative(),
  /** Attack speed for melee. */
  fireRate: z.number().nonnegative(),
  multishot: z.number().positive().nullable(),
  magazineSize: z.number().int().nonnegative().nullable(),
  reloadTime: z.number().nonnegative().nullable(),
});

/** Weapons built from parts: Kitguns (Fortuna) and Zaws (Cetus). */
export const MODULAR_WEAPON_KINDS = ["kitgun", "zaw"] as const;
export const WEAPON_PART_KINDS = ["grip", "loader", "link"] as const;
/** The parts each modular weapon is built from, besides its Chamber or Strike. */
export const MODULAR_WEAPON_PARTS = {
  kitgun: ["grip", "loader"],
  zaw: ["grip", "link"],
} as const satisfies Record<
  (typeof MODULAR_WEAPON_KINDS)[number],
  readonly (typeof WEAPON_PART_KINDS)[number][]
>;
/** A Zaw's grip makes it one-handed or two-handed, which sets its class. */
export const ZAW_HANDS = ["one-handed", "two-handed"] as const;
/** A Kitgun loader picks one of its chamber's magazine sizes. */
export const KITGUN_MAGAZINE_TIERS = [
  "lowest",
  "low",
  "med",
  "high",
  "highest",
  "super-highest",
  "mega-highest",
  "giga-highest",
] as const;

const ModularPartsSchema = z.object({ grip: Id, loader: Id.optional(), link: Id.optional() });

/**
 * What a Kitgun Chamber or Zaw Strike brings; the parts add the rest (`asModularWeapon` in the
 * engine). The weapon's `stats` and `attacks` are those of its `defaultParts`.
 */
export const ModularWeaponSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("kitgun"),
    /** The Chamber, shared by its primary and secondary weapons ("catchmoon"). */
    chamber: Id,
    /** Damage per grip (grip part id). */
    damageByGrip: z.record(Id, DamageSchema),
    fireRateByGrip: z.record(Id, z.number().positive()),
    /** Beam range per grip, in metres. Null for chambers that aren't beams. */
    rangeByGrip: z.record(Id, z.number().positive()).nullable(),
    magazineByTier: z.record(z.enum(KITGUN_MAGAZINE_TIERS), z.number().int().positive()),
    criticalChance: z.number().nonnegative(),
    criticalMultiplier: z.number().nonnegative(),
    statusChance: z.number().nonnegative(),
    defaultParts: ModularPartsSchema,
  }),
  z.object({
    kind: z.literal("zaw"),
    /** The Strike, shared by its one-handed and two-handed weapons ("balla"). */
    strike: Id,
    hands: z.enum(ZAW_HANDS),
    /** The Strike's damage; its ratio is kept when the parts add damage. */
    damage: DamageSchema,
    /** Added to the grip's base speed. */
    speed: z.number(),
    criticalChance: z.number().nonnegative(),
    criticalMultiplier: z.number().nonnegative(),
    statusChance: z.number().nonnegative(),
    /** Two-handed Zaws multiply their damage by a factor that depends on the Strike. */
    damageFactor: z.number().positive(),
    defaultParts: ModularPartsSchema,
  }),
]);

/** A Kitgun grip or loader, or a Zaw grip or link, from the wiki's Module:Modular/data. */
export const WeaponPartSchema = z.object({
  id: Id,
  name: z.string().min(1),
  modular: z.enum(MODULAR_WEAPON_KINDS),
  part: z.enum(WEAPON_PART_KINDS),
  /** Kitgun grips: whether the Kitgun is a primary or secondary weapon. Null otherwise. */
  slot: z.enum(["primary", "secondary"]).nullable(),
  /** Zaw grips: one-handed or two-handed. Null otherwise. */
  hands: z.enum(ZAW_HANDS).nullable(),
  /** Zaw grips and links: damage added to the Strike's total. */
  damage: z.number(),
  /** Zaw grips: base attack speed. Links: speed added to it. */
  speed: z.number(),
  /** Loaders and links: added to the Chamber's or Strike's. */
  criticalChance: z.number(),
  criticalMultiplier: z.number(),
  statusChance: z.number(),
  /** Loaders: which of the Chamber's magazine sizes, and the reload time in seconds. */
  magazineTier: z.enum(KITGUN_MAGAZINE_TIERS).nullable(),
  reloadTime: z.number().positive().nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

export const WeaponSchema = z.object({
  id: Id,
  name: z.string().min(1),
  slot: z.enum(WEAPON_SLOTS),
  type: z.enum(WEAPON_TYPES),
  /** The wiki's class ("Sniper Rifle", "Nikana"…), for display and melee mod groups. */
  classId: Id,
  className: z.string().min(1),
  /** Groups variants: "Soma", "Soma Prime" → "Soma". */
  familyName: z.string().min(1),
  description: z.string(),
  masteryRequirement: z.number().int().nonnegative(),
  /** 30, or 40 for Kuva, Tenet, Coda and similar weapons. */
  maxRank: z.number().int().positive(),
  polarities: z.object({
    normal: z.array(PolaritySchema),
    exilus: PolaritySchema.nullable(),
    stance: PolaritySchema.nullable(),
  }),
  /**
   * DE's compatibility tags as the wiki records them ("AOE", "PROJECTILE", "NIKANAS_STANCE"…),
   * plus a few the wiki leaves out, derived from the source (see weapon-tags.ts).
   */
  compatibilityTags: z.array(z.string().min(1)),
  trigger: z.string().nullable(),
  /** The main attack, as the arsenal shows it at rank 0 with no mods. */
  stats: WeaponStatsSchema,
  melee: z
    .object({
      range: z.number().nonnegative(),
      followThrough: z.number().nonnegative().nullable(),
      blockingAngle: z.number().nonnegative().nullable(),
      comboDuration: z.number().nonnegative().nullable(),
      heavyAttackDamage: z.number().nonnegative().nullable(),
      windUp: z.number().nonnegative().nullable(),
      slamAttack: z.number().nonnegative().nullable(),
      heavySlamAttack: z.number().nonnegative().nullable(),
      slideAttack: z.number().nonnegative().nullable(),
    })
    .nullable(),
  attacks: z.array(WeaponAttackSchema),
  /**
   * An arch-gun used as a heavy weapon in normal missions ("atmosphere" on the wiki), with its
   * own class and stats. Null for every other weapon.
   */
  atmosphere: z
    .object({
      className: z.string().min(1),
      stats: WeaponStatsSchema,
      attacks: z.array(WeaponAttackSchema),
    })
    .nullable(),
  /**
   * A companion's weapon: "robotic" for sentinel weapons, modded like other weapons of their
   * type; "beast" for a beast's claws, which take only beast claw mods and a posture.
   * Null for the player's own weapons.
   */
  companion: z.enum(["robotic", "beast"]).nullable(),
  /** Kitguns and Zaws: built from parts. Absent for every other weapon. */
  modular: ModularWeaponSchema.optional(),
  /** Riven disposition, 1 to 5. */
  disposition: z.number().int().min(1).max(5).nullable(),
  isPrime: z.boolean(),
  vaulted: z.boolean().nullable(),
  releaseDate: z.string().nullable(),
  introducedIn: z.string().nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/**
 * Which weapons a weapon mod fits. A weapon fits a rule when it's in the slot, has one
 * of the types and ids (when listed), has at least one of `anyOfTags` (when listed) and
 * none of `excludedTags`. These follow DE's compatibility tags, as the wiki records them.
 */
export const WeaponModCompatibilitySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("rule"),
    slot: z.enum(WEAPON_SLOTS),
    weaponTypes: z.array(z.enum(WEAPON_TYPES)).nullable(),
    weaponIds: z.array(Id).nullable(),
    anyOfTags: z.array(z.string().min(1)),
    excludedTags: z.array(z.string().min(1)),
  }),
  /** Source target we couldn't map to weapons. Kept, flagged, not usable yet. */
  z.object({ kind: z.literal("unresolved"), sourceTarget: z.string() }),
]);

export const WeaponModSchema = ModSchema.omit({ compatibility: true }).extend({
  /** Stances go in the melee stance slot; the rest in normal or Exilus slots. */
  category: z.enum(["primary", "secondary", "melee", "stance", "arch-gun", "arch-melee"]),
  compatibility: WeaponModCompatibilitySchema,
  /**
   * Mods that can't be equipped alongside this one, beyond the same name with a Primed or
   * Amalgam prefix (Critical Delay and Point Strike; Galvanized Chamber and Split Chamber).
   */
  incompatibleModIds: z.array(Id),
});

/** A primary, secondary or melee arcane. */
export const WeaponArcaneSchema = z.object({
  id: Id,
  name: z.string().min(1),
  slot: z.enum(WEAPON_SLOTS),
  /**
   * Kitgun arcanes (Pax, Residual) and Zaw arcanes (Exodia): only gilded weapons of that kind,
   * in their own arcane slot. Absent for every other arcane.
   */
  modular: z.enum(MODULAR_WEAPON_KINDS).optional(),
  /** Null: any weapon in the slot. Otherwise only these types (bow or shotgun arcanes). */
  weaponTypes: z.array(z.enum(WEAPON_TYPES)).nullable(),
  rarity: z.string().min(1),
  maxRank: z.number().int().nonnegative(),
  rankDescriptions: z.array(z.array(z.string()).min(1)).min(1),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** Sentinels (robotic) and beasts (Kavats, Kubrows, Vulpaphylas, Predasites). */
export const COMPANION_CLASSES = ["robotic", "beast"] as const;
/** Companions built from parts at Fortuna: the companion is the Model, the rest is chosen. */
export const MODULAR_COMPANIONS = ["moa", "hound"] as const;
export const COMPANION_PART_KINDS = ["core", "gyro", "bracket", "stabilizer"] as const;
/** The parts each modular companion is built from, besides its Model. */
export const MODULAR_COMPANION_PARTS = {
  moa: ["core", "gyro", "bracket"],
  hound: ["core", "bracket", "stabilizer"],
} as const satisfies Record<
  (typeof MODULAR_COMPANIONS)[number],
  readonly (typeof COMPANION_PART_KINDS)[number][]
>;

export const CompanionSchema = z.object({
  id: Id,
  name: z.string().min(1),
  /** The wiki's companion type: Sentinel, Kavat, Kubrow, Vulpaphyla or Predasite. */
  type: z.string().min(1),
  class: z.enum(COMPANION_CLASSES),
  /** DE's tags for which companion mods fit ("KAVAT_MOD", "SENTINEL_MOD"…), from the wiki. */
  compatibilityTags: z.array(z.string().min(1)),
  description: z.string(),
  masteryRequirement: z.number().int().nonnegative(),
  maxRank: z.number().int().positive(),
  /** Pre-installed polarities, without positions (like a Warframe's). */
  polarities: z.array(PolaritySchema),
  /** As the source lists them: rank 0 for sentinels, the full values for beasts. */
  stats: z.object({
    health: z.number().nonnegative(),
    shield: z.number().nonnegative(),
    armor: z.number().nonnegative(),
    energy: z.number().nonnegative(),
  }),
  /** Sentinels' health, shield and armor grow with rank; beasts have theirs from rank 0. */
  statsGrowWithRank: z.boolean(),
  /**
   * A beast's own claws, or the weapon a Hound's Model comes with (a weapon id). Null for
   * sentinels and MOAs, which take any robotic weapon.
   */
  weaponId: Id.nullable(),
  /** MOAs and Hounds: this is the Model, and the build picks the other parts. */
  modular: z.enum(MODULAR_COMPANIONS).nullable(),
  isPrime: z.boolean(),
  vaulted: z.boolean().nullable(),
  releaseDate: z.string().nullable(),
  introducedIn: z.string().nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/**
 * Which companions a companion mod fits: one of `companionIds` when listed, and one of
 * `anyOfTags` when listed. Neither listed: every companion.
 */
export const CompanionModCompatibilitySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("rule"),
    companionIds: z.array(Id).nullable(),
    anyOfTags: z.array(z.string().min(1)),
  }),
  z.object({ kind: z.literal("unresolved"), sourceTarget: z.string() }),
]);

export const CompanionModSchema = ModSchema.omit({ compatibility: true }).extend({
  compatibility: CompanionModCompatibilitySchema,
  /** A behaviour the companion uses by slot priority (Vacuum, Charm, the Bond mods…). */
  isPrecept: z.boolean(),
  /** Mods that can't be equipped alongside this one (Link Vitality and Enhanced Vitality). */
  incompatibleModIds: z.array(Id),
  /**
   * MOA and Hound precepts that limit each other: a MOA takes 2 "moa-precept" mods, a Hound
   * one "hound-audit", one "hound-denial" and one "hound-prospectus".
   */
  exclusiveGroup: z.string().min(1).nullable(),
});

/** How many mods of one exclusive group a companion can equip (MOA and Hound pages). */
export const COMPANION_EXCLUSIVE_GROUP_LIMITS: Record<string, number> = {
  "moa-precept": 2,
  "hound-audit": 1,
  "hound-denial": 1,
  "hound-prospectus": 1,
};

const PartStatsSchema = z.object({
  health: z.number(),
  shield: z.number(),
  armor: z.number(),
});

/** A MOA or Hound part, written by hand from the wiki (the source has no part stats). */
export const CompanionPartSchema = z.object({
  id: Id,
  name: z.string().min(1),
  modular: z.enum(MODULAR_COMPANIONS),
  part: z.enum(COMPANION_PART_KINDS),
  description: z.string(),
  /** A Hound's Core sets its base health, shield and armour. Null for other parts. */
  baseStats: PartStatsSchema.nullable(),
  /** Percent bonus as built, as fractions (0.05 = +5%). Gilding doubles it. */
  statBonus: PartStatsSchema,
  /** The polarity a MOA Bracket or Hound Stabilizer adds to the four Penjaga slots. */
  polarity: PolaritySchema.nullable(),
  /** The precept a Hound Bracket or Stabilizer comes with. */
  preceptModId: Id.nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** One of an Archwing's four abilities. */
export const ArchwingAbilitySchema = z.object({
  id: Id,
  name: z.string().min(1),
  description: z.string(),
});

/** An Archwing (Odonata, Amesha, Elytron, Itzal…). Built like a Warframe, without aura or Exilus. */
export const ArchwingSchema = z.object({
  id: Id,
  name: z.string().min(1),
  description: z.string(),
  masteryRequirement: z.number().int().nonnegative(),
  maxRank: z.number().int().positive(),
  /** At rank 0, as the source lists them. */
  baseStats: z.object({
    health: z.number().nonnegative(),
    shield: z.number().nonnegative(),
    armor: z.number().nonnegative(),
    energy: z.number().nonnegative(),
    /** Flight speed. */
    sprintSpeed: z.number().positive(),
  }),
  /** At rank 30, from the gains the wiki's Archwing page lists (Update 34). */
  rank30Stats: z.object({
    health: z.number().nonnegative(),
    shield: z.number().nonnegative(),
    energy: z.number().nonnegative(),
  }),
  /** Pre-installed polarities, without positions. */
  polarities: z.array(PolaritySchema),
  abilities: z.array(ArchwingAbilitySchema).min(1),
  isPrime: z.boolean(),
  vaulted: z.boolean().nullable(),
  releaseDate: z.string().nullable(),
  introducedIn: z.string().nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** Which Archwings an Archwing mod fits: every one, or the named ones (augments). */
export const ArchwingModCompatibilitySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("rule"), archwingIds: z.array(Id).nullable() }),
  z.object({ kind: z.literal("unresolved"), sourceTarget: z.string() }),
]);

export const ArchwingModSchema = ModSchema.omit({ compatibility: true }).extend({
  compatibility: ArchwingModCompatibilitySchema,
});

/**
 * A Necramech (Bonewidow, Voidrig; V0.6 step 14). Built like an Archwing, so it has the same
 * shape: `rank30Stats` are its max rank stats (ranks 31 to 40 add only mod capacity), and
 * `baseStats.sprintSpeed` is its sprint speed.
 */
export const NecramechSchema = ArchwingSchema;

/** Which Necramechs a Necramech mod fits: every one (`archwingIds: null`) or the named ones. */
export const NecramechModSchema = ArchwingModSchema;

/** A K-Drive part. The board names the K-Drive; noses, reactors and jets only change its look. */
export const KDRIVE_PART_KINDS = ["board", "nose", "reactor", "jet"] as const;

/**
 * A K-Drive (V0.6 step 16), named after its board (Bad Baby, Flatbelly…). Its parts don't change
 * its stats, so every K-Drive has the same `baseStats`, written by hand from the wiki.
 */
export const KDriveSchema = z.object({
  id: Id,
  name: z.string().min(1),
  description: z.string(),
  masteryRequirement: z.number().int().nonnegative(),
  maxRank: z.number().int().positive(),
  baseStats: z.object({
    speed: z.number().positive(),
    boostSpeed: z.number().positive(),
    jumpHeight: z.number().positive(),
    /** Seconds. */
    jumpChargeTime: z.number().positive(),
  }),
  /** Pre-installed polarities, without positions (none so far). */
  polarities: z.array(PolaritySchema),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** A K-Drive nose, reactor or jet: cosmetic, so any of them goes on any board. */
export const KDrivePartSchema = z.object({
  id: Id,
  name: z.string().min(1),
  part: z.enum(KDRIVE_PART_KINDS),
  description: z.string(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** Which K-Drives a K-Drive mod fits: every one (`archwingIds: null`). */
export const KDriveModSchema = ArchwingModSchema;

/** Amp parts (V0.6 step 17): the prism fires first, the scaffold second, the brace adds a bonus. */
export const AMP_PART_KINDS = ["prism", "scaffold", "brace"] as const;

/** An Amp with no brace bonus: its energy pool, seconds before it recharges, and energy per second. */
export const AMP_BASE_ENERGY = { pool: 100, rechargeDelay: 2, rechargeRate: 30 } as const;

/** One damage instance of an Amp shot: the hit, or its explosion or fragments. */
export const AmpAttackSchema = z.object({
  name: z.string().min(1),
  damage: DamageSchema,
  multishot: z.number().positive(),
  criticalChance: z.number().nonnegative(),
  criticalMultiplier: z.number().positive(),
  statusChance: z.number().nonnegative(),
  /** Metres, when the wiki gives one. */
  range: z.number().positive().nullable(),
  shotType: z.string().min(1),
});

/** A prism's or scaffold's fire mode, written by hand from the wiki. */
export const AmpFireSchema = z.object({
  trigger: z.string().min(1),
  /** Shots per second. */
  fireRate: z.number().positive(),
  /** Amp energy per shot (per tick for held beams). */
  energyCost: z.number().positive(),
  /** Seconds to charge a shot (Pencha). */
  chargeTime: z.number().positive().nullable(),
  /** Shots per burst. */
  burstCount: z.number().int().positive().nullable(),
  attacks: z.array(AmpAttackSchema).min(1),
});

/** What a brace adds: flat amounts, with chances as fractions (+12% = 0.12). */
export const AmpBraceBonusSchema = z.object({
  energy: z.number(),
  rechargeDelay: z.number(),
  rechargeRate: z.number(),
  criticalChance: z.number(),
  statusChance: z.number(),
});

export const AmpPartSchema = z.object({
  id: Id,
  name: z.string().min(1),
  part: z.enum(AMP_PART_KINDS),
  description: z.string(),
  /** Prisms and scaffolds. Null for the Mote Amp's scaffold, which has no second fire. */
  fire: AmpFireSchema.nullable(),
  /** Braces only. */
  bonus: AmpBraceBonusSchema.nullable(),
  /** The Mote Amp comes built: its three parts only go together. */
  mote: z.boolean(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** An arcane for the Operator (Magus, Emergence) or for the Amp (Virtuos, Eternal). */
export const OperatorArcaneSchema = ArcaneSchema.extend({
  equips: z.enum(["operator", "amp"]),
});

/** Madurai, Vazarin, Naramon, Unairu and Zenurik, by the source's names for them. */
export const FOCUS_SCHOOLS = ["madurai", "vazarin", "naramon", "unairu", "zenurik"] as const;
/** Way-bound nodes work with any school; the rest only with their own. */
export const FOCUS_NODE_GROUPS = ["waybound", "passive", "ability", "tauron"] as const;

export const FocusNodeSchema = z.object({
  id: Id,
  name: z.string().min(1),
  group: z.enum(FOCUS_NODE_GROUPS),
  maxRank: z.number().int().nonnegative(),
  /** The node's text at max rank. */
  description: z.string(),
  source: SourceRefSchema,
});

export const FocusSchoolSchema = z.object({
  id: z.enum(FOCUS_SCHOOLS),
  name: z.string().min(1),
  description: z.string().min(1),
  nodes: z.array(FocusNodeSchema).min(1),
  /** The source has no record for a school, so this is the folder its nodes are in. */
  source: SourceRefSchema,
});

/**
 * Plexus mods (V0.6 step 18). Integrated mods use the Plexus's capacity and the aura adds to it;
 * Battle and Tactical mods use none, and the Plexus takes one Defensive, one Offensive and one
 * Super of each.
 */
export const PLEXUS_GROUPS = ["integrated", "aura", "battle", "tactical"] as const;
export const PLEXUS_ABILITY_TYPES = ["defensive", "offensive", "super"] as const;

export const PlexusModSchema = ModSchema.omit({ compatibility: true }).extend({
  group: z.enum(PLEXUS_GROUPS),
  /** Battle and Tactical mods only. */
  abilityType: z.enum(PLEXUS_ABILITY_TYPES).nullable(),
});

/** Sigma parts are researched in the Dojo; the houses' come from wreckage with random stats. */
export const RAILJACK_HOUSES = ["sigma", "lavan", "vidar", "zetki"] as const;
export const RAILJACK_COMPONENT_KINDS = ["shieldArray", "engines", "plating", "reactor"] as const;

/**
 * The stats each component kind rolls. Shield recharge is a fraction of max shields a second;
 * the delay reduction is seconds off the Railjack's 5 s; engine boost adds to its 1.25×; reactor
 * stats are fractions (+40% = 0.4).
 */
export const RAILJACK_COMPONENT_STATS = {
  shieldArray: ["shieldCapacity", "shieldRecharge", "shieldRechargeDelayReduction"],
  engines: ["engineSpeed", "engineBoost"],
  plating: ["hull", "armor"],
  reactor: ["abilityStrength", "abilityDuration", "abilityRange"],
} as const;

export const RailjackStatRangeSchema = z
  .object({ min: z.number().nonnegative(), max: z.number().nonnegative() })
  .refine((r) => r.max >= r.min, "max below min");

/**
 * A kind of component (Lavan Shield Array Mk III…), with the range each stat rolls in. Sigma
 * stats are fixed (min = max); Mk 0 is the Railjack's own, before any is installed.
 */
export const RailjackComponentSchema = z.object({
  id: Id,
  name: z.string().min(1),
  kind: z.enum(RAILJACK_COMPONENT_KINDS),
  house: z.enum(RAILJACK_HOUSES),
  mark: z.number().int().min(0).max(3),
  stats: z.record(z.string(), RailjackStatRangeSchema),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** The Railjack itself: what components and mods start from. */
export const RailjackSchema = z.object({
  id: Id,
  name: z.string().min(1),
  description: z.string(),
  baseStats: z.object({
    /** Seconds before shields recharge, before a Shield Array's reduction. */
    shieldRechargeDelay: z.number().positive(),
    /** m/s, before Engines. */
    speed: z.number().positive(),
    /** Before Engines; speed while boosting is speed times this. */
    boostMultiplier: z.number().positive(),
    forgeCapacity: z.number().positive(),
  }),
  /** The Plexus's pre-installed polarities, on its first integrated slots. */
  plexusPolarities: z.array(PolaritySchema),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

/** Turrets (pilot and gunner), ordnance, and the forward artillery (the Tunguska Cannon). */
export const RAILJACK_ARMAMENT_SLOTS = ["turret", "ordnance", "artillery"] as const;

export const RailjackArmamentSchema = z.object({
  id: Id,
  name: z.string().min(1),
  slot: z.enum(RAILJACK_ARMAMENT_SLOTS),
  /** Carcinnox, Photor, Tycho Seeker… */
  family: z.string().min(1),
  house: z.enum(RAILJACK_HOUSES),
  /** 0 for the Railjack's own (no Mk), then Mk I to Mk IV. */
  mark: z.number().int().min(0).max(4),
  description: z.string(),
  trigger: z.string().min(1),
  /** Shots per second. */
  fireRate: z.number().positive(),
  /** Seconds to charge a shot (the Tunguska Cannon). */
  chargeTime: z.number().positive().nullable(),
  multishot: z.number().positive(),
  damage: DamageSchema,
  criticalChance: z.number().nonnegative(),
  criticalMultiplier: z.number().positive(),
  statusChance: z.number().nonnegative(),
  /** Munitions (ordnance) or Dome Charges (artillery). Null for turrets, which overheat. */
  ammo: z.number().int().positive().nullable(),
  /** Seconds. */
  reloadTime: z.number().positive().nullable(),
  wikiUrl: z.url().nullable(),
  source: SourceRefSchema,
});

export type Polarity = z.infer<typeof PolaritySchema>;
export type WarframeVariant = z.infer<typeof WarframeVariantSchema>;
export type Warframe = z.infer<typeof WarframeSchema>;
export type Ability = z.infer<typeof AbilitySchema>;
export type ModCompatibility = z.infer<typeof ModCompatibilitySchema>;
export type Mod = z.infer<typeof ModSchema>;
export type Arcane = z.infer<typeof ArcaneSchema>;
export type ShardColor = (typeof SHARD_COLORS)[number];
export type ShardEffect = z.infer<typeof ShardEffectSchema>;
export type Shard = z.infer<typeof ShardSchema>;

export type WeaponSlot = (typeof WEAPON_SLOTS)[number];
export type WeaponType = (typeof WEAPON_TYPES)[number];
export type DamageType = (typeof DAMAGE_TYPES)[number];
export type Damage = z.infer<typeof DamageSchema>;
export type WeaponAttack = z.infer<typeof WeaponAttackSchema>;
export type Weapon = z.infer<typeof WeaponSchema>;
export type WeaponModCompatibility = z.infer<typeof WeaponModCompatibilitySchema>;
export type WeaponMod = z.infer<typeof WeaponModSchema>;
export type WeaponArcane = z.infer<typeof WeaponArcaneSchema>;
export type ModularWeaponKind = (typeof MODULAR_WEAPON_KINDS)[number];
export type WeaponPartKind = (typeof WEAPON_PART_KINDS)[number];
export type ZawHands = (typeof ZAW_HANDS)[number];
export type KitgunMagazineTier = (typeof KITGUN_MAGAZINE_TIERS)[number];
export type ModularWeapon = z.infer<typeof ModularWeaponSchema>;
export type WeaponPart = z.infer<typeof WeaponPartSchema>;
export type CompanionClass = (typeof COMPANION_CLASSES)[number];
export type Companion = z.infer<typeof CompanionSchema>;
export type CompanionModCompatibility = z.infer<typeof CompanionModCompatibilitySchema>;
export type CompanionMod = z.infer<typeof CompanionModSchema>;
export type ModularCompanion = (typeof MODULAR_COMPANIONS)[number];
export type CompanionPartKind = (typeof COMPANION_PART_KINDS)[number];
export type CompanionPart = z.infer<typeof CompanionPartSchema>;
export type WeaponStats = z.infer<typeof WeaponStatsSchema>;
export type ArchwingAbility = z.infer<typeof ArchwingAbilitySchema>;
export type Archwing = z.infer<typeof ArchwingSchema>;
export type ArchwingModCompatibility = z.infer<typeof ArchwingModCompatibilitySchema>;
export type ArchwingMod = z.infer<typeof ArchwingModSchema>;
export type Necramech = z.infer<typeof NecramechSchema>;
export type NecramechMod = z.infer<typeof NecramechModSchema>;
export type KDrive = z.infer<typeof KDriveSchema>;
export type KDrivePartKind = (typeof KDRIVE_PART_KINDS)[number];
export type KDrivePart = z.infer<typeof KDrivePartSchema>;
export type KDriveMod = z.infer<typeof KDriveModSchema>;
export type AmpPartKind = (typeof AMP_PART_KINDS)[number];
export type AmpAttack = z.infer<typeof AmpAttackSchema>;
export type AmpFire = z.infer<typeof AmpFireSchema>;
export type AmpBraceBonus = z.infer<typeof AmpBraceBonusSchema>;
export type AmpPart = z.infer<typeof AmpPartSchema>;
export type OperatorArcane = z.infer<typeof OperatorArcaneSchema>;
export type FocusSchoolId = (typeof FOCUS_SCHOOLS)[number];
export type FocusNodeGroup = (typeof FOCUS_NODE_GROUPS)[number];
export type FocusNode = z.infer<typeof FocusNodeSchema>;
export type FocusSchool = z.infer<typeof FocusSchoolSchema>;
export type PlexusGroup = (typeof PLEXUS_GROUPS)[number];
export type PlexusAbilityType = (typeof PLEXUS_ABILITY_TYPES)[number];
export type PlexusMod = z.infer<typeof PlexusModSchema>;
export type RailjackHouse = (typeof RAILJACK_HOUSES)[number];
export type RailjackComponentKind = (typeof RAILJACK_COMPONENT_KINDS)[number];
export type RailjackComponent = z.infer<typeof RailjackComponentSchema>;
export type Railjack = z.infer<typeof RailjackSchema>;
export type RailjackArmamentSlot = (typeof RAILJACK_ARMAMENT_SLOTS)[number];
export type RailjackArmament = z.infer<typeof RailjackArmamentSchema>;

/** Whether a weapon swings (melee, arch-melee) rather than shoots. */
export function isMeleeSlot(slot: WeaponSlot): boolean {
  return (MELEE_WEAPON_SLOTS as readonly string[]).includes(slot);
}

/** Whether a weapon belongs to an Archwing (arch-gun, arch-melee). */
export function isArchSlot(slot: WeaponSlot): boolean {
  return (ARCH_WEAPON_SLOTS as readonly string[]).includes(slot);
}

/** Whether an Archwing mod fits an Archwing. */
export function archwingModFits(
  mod: Pick<ArchwingMod, "compatibility">,
  archwing: Pick<Archwing, "id">,
): boolean {
  const c = mod.compatibility;
  return c.kind === "rule" && (!c.archwingIds || c.archwingIds.includes(archwing.id));
}

/** Whether a weapon mod fits a weapon. Shared by the pipeline's checks, the catalog and the engine. */
export function weaponModFits(mod: Pick<WeaponMod, "compatibility">, weapon: Weapon): boolean {
  const c = mod.compatibility;
  if (c.kind !== "rule" || c.slot !== weapon.slot) return false;
  if (c.weaponTypes && !c.weaponTypes.includes(weapon.type)) return false;
  if (c.weaponIds && !c.weaponIds.includes(weapon.id)) return false;
  const tags = new Set(weapon.compatibilityTags);
  if (c.anyOfTags.length && !c.anyOfTags.some((t) => tags.has(t))) return false;
  return !c.excludedTags.some((t) => tags.has(t));
}

/** Whether a weapon arcane fits a weapon. */
/** Companion weapons take no arcanes (https://wiki.warframe.com/w/Sentinel). */
export function weaponArcaneFits(arcane: WeaponArcane, weapon: Weapon): boolean {
  if (arcane.modular) return weapon.modular?.kind === arcane.modular;
  return (
    !weapon.companion &&
    arcane.slot === weapon.slot &&
    (!arcane.weaponTypes || arcane.weaponTypes.includes(weapon.type))
  );
}

/** Whether a part goes on a modular weapon: its kind, and the grip's slot or hands. */
export function weaponPartFits(part: WeaponPart, weapon: Weapon): boolean {
  const m = weapon.modular;
  if (!m || part.modular !== m.kind) return false;
  if (!(MODULAR_WEAPON_PARTS[m.kind] as readonly string[]).includes(part.part)) return false;
  if (part.part !== "grip") return true;
  return m.kind === "kitgun" ? part.slot === weapon.slot : part.hands === m.hands;
}

/** Whether a companion mod fits a companion. Shared by the pipeline's checks and the engine. */
export function companionModFits(
  mod: Pick<CompanionMod, "compatibility">,
  companion: Pick<Companion, "id" | "compatibilityTags">,
): boolean {
  const c = mod.compatibility;
  if (c.kind !== "rule") return false;
  if (c.companionIds && !c.companionIds.includes(companion.id)) return false;
  return !c.anyOfTags.length || c.anyOfTags.some((t) => companion.compatibilityTags.includes(t));
}

export const WarframeListSchema = z.array(WarframeSchema);
export const AbilityListSchema = z.array(AbilitySchema);
export const ModListSchema = z.array(ModSchema);
export const ArcaneListSchema = z.array(ArcaneSchema);
export const ShardListSchema = z.array(ShardSchema);
export const WeaponListSchema = z.array(WeaponSchema);
export const WeaponModListSchema = z.array(WeaponModSchema);
export const WeaponArcaneListSchema = z.array(WeaponArcaneSchema);
export const WeaponPartListSchema = z.array(WeaponPartSchema);
export const CompanionListSchema = z.array(CompanionSchema);
export const CompanionModListSchema = z.array(CompanionModSchema);
export const CompanionPartListSchema = z.array(CompanionPartSchema);
export const ArchwingListSchema = z.array(ArchwingSchema);
export const ArchwingModListSchema = z.array(ArchwingModSchema);
export const NecramechListSchema = z.array(NecramechSchema);
export const NecramechModListSchema = z.array(NecramechModSchema);
export const KDriveListSchema = z.array(KDriveSchema);
export const KDrivePartListSchema = z.array(KDrivePartSchema);
export const KDriveModListSchema = z.array(KDriveModSchema);
export const AmpPartListSchema = z.array(AmpPartSchema);
export const OperatorArcaneListSchema = z.array(OperatorArcaneSchema);
export const FocusSchoolListSchema = z.array(FocusSchoolSchema);
export const PlexusModListSchema = z.array(PlexusModSchema);
export const RailjackListSchema = z.array(RailjackSchema);
export const RailjackComponentListSchema = z.array(RailjackComponentSchema);
export const RailjackArmamentListSchema = z.array(RailjackArmamentSchema);
