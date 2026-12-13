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

export const WarframeListSchema = z.array(WarframeSchema);
export const AbilityListSchema = z.array(AbilitySchema);
export const ModListSchema = z.array(ModSchema);
export const ArcaneListSchema = z.array(ArcaneSchema);
export const ShardListSchema = z.array(ShardSchema);
