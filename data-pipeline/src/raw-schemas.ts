import { z } from "zod";

/**
 * Loose schemas for the raw WFCD records: only the fields we read, with the
 * rest passed through. If the source renames or retypes a field we rely on,
 * the import fails loudly instead of producing quietly wrong data.
 */

export const RawAbilitySchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
});

export const RawWarframeSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  passiveDescription: z.string().optional(),
  health: z.number(),
  shield: z.number(),
  armor: z.number(),
  power: z.number(),
  sprintSpeed: z.number().optional(),
  masteryReq: z.number().optional(),
  abilities: z.array(RawAbilitySchema),
  productCategory: z.string().optional(),
  type: z.string(),
  isPrime: z.boolean(),
  aura: z.union([z.string(), z.array(z.string())]).optional(),
  exilusPolarity: z.string().optional(),
  polarities: z.array(z.string()).optional(),
  vaulted: z.boolean().optional(),
  releaseDate: z.string().optional(),
  introduced: z.looseObject({ name: z.string() }).optional(),
  wikiaUrl: z.string().optional(),
  excludeFromCodex: z.boolean().optional(),
});

export const RawModSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  type: z.string(),
  polarity: z.string().optional(),
  rarity: z.string().optional(),
  baseDrain: z.number().optional(),
  fusionLimit: z.number().optional(),
  compatName: z.string().optional(),
  levelStats: z.array(z.looseObject({ stats: z.array(z.string()) })).optional(),
  isExilus: z.boolean().optional(),
  isUtility: z.boolean().optional(),
  isAugment: z.boolean().optional(),
  excludeFromCodex: z.boolean().optional(),
  wikiaUrl: z.string().optional(),
});

export const RawArcaneSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  /** Missing on a few unreleased entries. */
  type: z.string().optional(),
  rarity: z.string().optional(),
  levelStats: z.array(z.looseObject({ stats: z.array(z.string()) })).optional(),
  excludeFromCodex: z.boolean().optional(),
  wikiaUrl: z.string().optional(),
});

const RawDamageSchema = z.record(z.string(), z.number());

export const RawAttackSchema = z.looseObject({
  name: z.string().min(1),
  speed: z.number().optional(),
  /** Percent, unlike the weapon's top-level fractions. */
  crit_chance: z.number().optional(),
  crit_mult: z.number().optional(),
  status_chance: z.number().optional(),
  shot_type: z.string().optional(),
  charge_time: z.number().optional(),
  damage: RawDamageSchema,
});

/** A record from Primary.json, Secondary.json or Melee.json. */
export const RawWeaponSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  type: z.string(),
  productCategory: z.string().optional(),
  description: z.string().optional(),
  masteryReq: z.number().optional(),
  maxLevelCap: z.number().optional(),
  polarities: z.array(z.string()).optional(),
  exilusPolarity: z.string().optional(),
  stancePolarity: z.string().optional(),
  trigger: z.string().optional(),
  criticalChance: z.number().optional(),
  criticalMultiplier: z.number().optional(),
  procChance: z.number().optional(),
  fireRate: z.number().optional(),
  multishot: z.number().optional(),
  magazineSize: z.number().optional(),
  reloadTime: z.number().optional(),
  totalDamage: z.number().optional(),
  damage: RawDamageSchema.optional(),
  range: z.number().optional(),
  followThrough: z.number().optional(),
  blockingAngle: z.number().optional(),
  comboDuration: z.number().optional(),
  heavyAttackDamage: z.number().optional(),
  windUp: z.number().optional(),
  slamAttack: z.number().optional(),
  heavySlamAttack: z.number().optional(),
  slideAttack: z.number().optional(),
  attacks: z.array(RawAttackSchema).optional(),
  disposition: z.number().optional(),
  isPrime: z.boolean().optional(),
  vaulted: z.boolean().optional(),
  releaseDate: z.string().optional(),
  introduced: z.looseObject({ name: z.string() }).optional(),
  wikiaUrl: z.string().optional(),
  excludeFromCodex: z.boolean().optional(),
});

/** A record from Sentinels.json or Pets.json. */
export const RawCompanionSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  type: z.string(),
  description: z.string().optional(),
  health: z.number().optional(),
  shield: z.number().optional(),
  armor: z.number().optional(),
  power: z.number().optional(),
  masteryReq: z.number().optional(),
  polarities: z.array(z.string()).optional(),
  isPrime: z.boolean().optional(),
  vaulted: z.boolean().optional(),
  releaseDate: z.string().optional(),
  introduced: z.looseObject({ name: z.string() }).optional(),
  wikiaUrl: z.string().optional(),
});

/** A record from Archwing.json. */
export const RawArchwingSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  health: z.number(),
  shield: z.number(),
  armor: z.number(),
  power: z.number(),
  sprintSpeed: z.number(),
  masteryReq: z.number().optional(),
  polarities: z.array(z.string()).optional(),
  abilities: z.array(RawAbilitySchema),
  isPrime: z.boolean().optional(),
  vaulted: z.boolean().optional(),
  releaseDate: z.string().optional(),
  introduced: z.looseObject({ name: z.string() }).optional(),
  wikiaUrl: z.string().optional(),
});

/** An attack as the wiki's companion weapon table writes it (beast claws). */
export const WikiAttackSchema = z.looseObject({
  AttackName: z.string().min(1),
  CritChance: z.number().optional(),
  CritMultiplier: z.number().optional(),
  StatusChance: z.number().optional(),
  FireRate: z.number().optional(),
  Multishot: z.number().optional(),
  ShotType: z.string().optional(),
  Damage: z.record(z.string(), z.number()),
});

/** The fields we read from the wiki's weapon tables. */
export const WikiWeaponSchema = z.looseObject({
  Name: z.string().min(1),
  InternalName: z.string().min(1),
  Class: z.string().min(1),
  Family: z.string().optional(),
  CompatibilityTags: z.array(z.string()).optional(),
  /** Companion weapons only: "Robotic", "Beast" or "Hound". */
  Slot: z.string().optional(),
  /** Companion weapons only: who carries it ("Smeeta Kavat"). */
  Users: z.array(z.string()).optional(),
  /** The page it links to, for beast claws the beast's own page. */
  Link: z.string().optional(),
  MaxRank: z.number().optional(),
  BlockAngle: z.number().optional(),
  Attacks: z.array(WikiAttackSchema).optional(),
  Mastery: z.number().optional(),
  Introduced: z.string().optional(),
  /** Arch-guns as heavy weapons: "Archgun (Atmosphere)". */
  Magazine: z.number().optional(),
  Reload: z.number().optional(),
});

/** The fields we read from the wiki's companion table. */
export const WikiCompanionSchema = z.looseObject({
  Name: z.string().min(1),
  InternalName: z.string().min(1),
  Type: z.string().min(1),
  CompatibilityTags: z.array(z.string()).optional(),
});

/** The fields we read from the wiki's mod table. */
export const WikiModSchema = z.looseObject({
  Name: z.string().min(1),
  InternalName: z.string().min(1),
  CompatibilityTags: z.array(z.string()).optional(),
  IncompatibilityTags: z.array(z.string()).optional(),
  /** Names of mods that can't be equipped alongside this one. */
  Incompatible: z.array(z.string()).optional(),
  /** What the mod is for ("Claws", "Companion", "Robotic", "Smeeta Kavat"…). */
  Type: z.string().optional(),
});

export type RawAttack = z.infer<typeof RawAttackSchema>;
export type RawWeapon = z.infer<typeof RawWeaponSchema>;
export type WikiWeapon = z.infer<typeof WikiWeaponSchema>;
export type WikiMod = z.infer<typeof WikiModSchema>;
export type WikiAttack = z.infer<typeof WikiAttackSchema>;
export type WikiCompanion = z.infer<typeof WikiCompanionSchema>;
export type RawCompanion = z.infer<typeof RawCompanionSchema>;
export type RawArcane = z.infer<typeof RawArcaneSchema>;
/** A Misc.json item. Only K-Drive parts are read (V0.6 step 16). */
export const RawMiscItemSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  type: z.string().optional(),
  description: z.string().optional(),
  masteryReq: z.number().optional(),
});

export type RawArchwing = z.infer<typeof RawArchwingSchema>;
export type RawMiscItem = z.infer<typeof RawMiscItemSchema>;
export type RawWarframe = z.infer<typeof RawWarframeSchema>;
export type RawAbility = z.infer<typeof RawAbilitySchema>;
export type RawMod = z.infer<typeof RawModSchema>;
