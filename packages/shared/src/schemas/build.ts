import { z } from "zod";

/**
 * Saved-build contract (master plan §12.2).
 *
 * Polarity and slot ids are plain strings for now. They become enums or
 * references once Milestone B confirms the real values from the catalog source.
 */

const Id = z.string().min(1).max(128);

export const ModSlotSchema = z.object({
  slotId: Id,
  modId: Id.nullable(),
  rank: z.number().int().min(0),
  polarityOverride: Id.optional(),
});

export const ShardSlotSchema = z.object({
  slotId: Id,
  shardId: Id.nullable(),
  /** Id of the chosen shard effect. */
  configuration: Id.optional(),
});

export const ArcaneSlotSchema = z.object({
  slotId: Id,
  arcaneId: Id.nullable(),
  rank: z.number().int().min(0),
});

/** A slot holding this mod id holds the build's Riven (`configuration.riven`). */
export const RIVEN_MOD_ID = "riven";
export const RIVEN_POLARITIES = ["madurai", "vazarin", "naramon"] as const;
export const RIVEN_MAX_RANK = 8;

/**
 * One Riven trait as the game shows it: percent traits as the percent number (+150.4 for
 * "+150.4% Critical Chance", −60 for a curse), faction traits as the multiplier (1.52 for
 * "x1.52 Damage to Grineer"), and metre, second and combo traits as the number.
 */
export const RivenStatSchema = z.object({
  statId: Id,
  value: z.number().finite().min(-10000).max(10000),
});

/** A Riven the player typed in. It belongs to the build's weapon and is never shared alone. */
export const RivenSchema = z.object({
  polarity: z.enum(RIVEN_POLARITIES),
  rank: z.number().int().min(0).max(RIVEN_MAX_RANK),
  /** Capacity cost on the mod card at this rank, before the slot's polarity. */
  drain: z.number().int().min(0).max(40),
  stats: z.array(RivenStatSchema).min(1).max(4),
});

/**
 * One installed Railjack component (V0.6 step 18): its kind's id (house and Mk) and the stats the
 * player typed in from their own roll, in the order of RAILJACK_COMPONENT_STATS for its kind.
 */
export const RailjackComponentChoiceSchema = z.object({
  componentId: Id,
  values: z.array(z.number().finite().min(0).max(100000)).max(3),
});

export const RailjackSetupSchema = z.object({
  components: z.object({
    shieldArray: RailjackComponentChoiceSchema,
    engines: RailjackComponentChoiceSchema,
    plating: RailjackComponentChoiceSchema,
    reactor: RailjackComponentChoiceSchema,
  }),
  /** Armament ids: the pilot's turret, the two side turrets (one choice), and ordnance. */
  armaments: z.object({
    pilot: Id.nullable(),
    gunner: Id.nullable(),
    ordnance: Id.nullable(),
  }),
});

export type RailjackComponentChoice = z.infer<typeof RailjackComponentChoiceSchema>;
export type RailjackSetup = z.infer<typeof RailjackSetupSchema>;

export const BuildConfigurationSchema = z.object({
  /** Orokin Reactor installed (doubles base mod capacity). */
  orokinReactor: z.boolean(),
  slots: z.array(ModSlotSchema).max(32),
  shards: z.array(ShardSlotSchema).max(16),
  arcanes: z.array(ArcaneSlotSchema).max(8),
  /** Weapon builds only. */
  riven: RivenSchema.optional(),
  /**
   * Kitgun and Zaw builds only: the chosen parts (part ids: a grip, and a loader or a link) and
   * whether it's gilded, which opens its own arcane slot.
   */
  weaponParts: z
    .object({
      gilded: z.boolean(),
      grip: Id,
      loader: Id.optional(),
      link: Id.optional(),
    })
    .optional(),
  /** MOA and Hound builds only: the chosen parts (part ids) and whether it's gilded. */
  modular: z
    .object({
      gilded: z.boolean(),
      core: Id.optional(),
      gyro: Id.optional(),
      bracket: Id.optional(),
      stabilizer: Id.optional(),
    })
    .optional(),
  /**
   * Amp builds only (V0.6 step 17): the scaffold and brace (part ids; the prism is the build's
   * item) and the Operator's Focus school, if chosen.
   */
  amp: z
    .object({
      scaffold: Id,
      brace: Id,
      focusSchool: Id.nullable(),
    })
    .optional(),
  /** Railjack builds only (V0.6 step 18): components and armaments. Plexus mods are in slots. */
  railjack: RailjackSetupSchema.optional(),
});

export type RivenStat = z.infer<typeof RivenStatSchema>;
export type Riven = z.infer<typeof RivenSchema>;

export type ModSlot = z.infer<typeof ModSlotSchema>;
export type ShardSlot = z.infer<typeof ShardSlotSchema>;
export type ArcaneSlot = z.infer<typeof ArcaneSlotSchema>;
export type BuildConfiguration = z.infer<typeof BuildConfigurationSchema>;

/** Saved builds are always private. Publishing makes a separate copy (community.ts). */
export const BuildVisibilitySchema = z.enum(["private"]);

export const SavedWarframeBuildSchema = z.object({
  id: Id,
  ownerId: Id,
  name: z.string().trim().min(1).max(80),
  warframeId: Id,

  gameDataVersion: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  calculationVersion: z.string().min(1),

  configuration: BuildConfigurationSchema,

  /** Server-side engine result at save time. Builds may be saved as drafts with problems. */
  validation: z.object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
  }),

  visibility: BuildVisibilitySchema,
  /** Shared build this one was copied from, to credit its author. Never changes. */
  basedOn: Id.optional(),
  /** Made with the remix panel from `basedOn`, not copied as it was. Only with `basedOn`. */
  remix: z.literal(true).optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type SavedWarframeBuild = z.infer<typeof SavedWarframeBuildSchema>;

/** Kinds of saved build. Warframe builds have no `kind` field, so builds saved before V0.6 keep working. */
export const WEAPON_BUILD_KINDS = [
  "primary",
  "secondary",
  "melee",
  "arch-gun",
  "arch-melee",
] as const;
export const BuildKindSchema = z.enum([
  "warframe",
  ...WEAPON_BUILD_KINDS,
  "companion",
  "archwing",
  "necramech",
  "k-drive",
  "amp",
  "railjack",
]);
export type BuildKind = z.infer<typeof BuildKindSchema>;
export type WeaponBuildKind = (typeof WEAPON_BUILD_KINDS)[number];

export function isWeaponBuildKind(kind: string): kind is WeaponBuildKind {
  return (WEAPON_BUILD_KINDS as readonly string[]).includes(kind);
}

/**
 * A saved weapon build. Same as a Warframe build, but with `kind` and `itemId` (the weapon)
 * instead of `warframeId`, and no shards.
 */
export const SavedWeaponBuildSchema = SavedWarframeBuildSchema.omit({
  warframeId: true,
}).extend({
  kind: z.enum(WEAPON_BUILD_KINDS),
  itemId: Id,
});

export type SavedWeaponBuild = z.infer<typeof SavedWeaponBuildSchema>;

/**
 * A saved companion build (a sentinel or beast, V0.6): like a weapon build, with `itemId` the
 * companion. Its weapon is built and saved on its own, as a weapon build.
 */
export const SavedCompanionBuildSchema = SavedWeaponBuildSchema.extend({
  kind: z.literal("companion"),
});

export type SavedCompanionBuild = z.infer<typeof SavedCompanionBuildSchema>;

/** A saved Archwing build (V0.6): like a companion build, with `itemId` the Archwing. */
export const SavedArchwingBuildSchema = SavedWeaponBuildSchema.extend({
  kind: z.literal("archwing"),
});

export type SavedArchwingBuild = z.infer<typeof SavedArchwingBuildSchema>;

/** A saved Necramech build (V0.6 step 14): like an Archwing build, with `itemId` the Necramech. */
export const SavedNecramechBuildSchema = SavedWeaponBuildSchema.extend({
  kind: z.literal("necramech"),
});

export type SavedNecramechBuild = z.infer<typeof SavedNecramechBuildSchema>;

/** A saved K-Drive build (V0.6 step 16): like an Archwing build, with `itemId` the board. */
export const SavedKDriveBuildSchema = SavedWeaponBuildSchema.extend({
  kind: z.literal("k-drive"),
});

export type SavedKDriveBuild = z.infer<typeof SavedKDriveBuildSchema>;

/**
 * A saved Amp build (V0.6 step 17), with `itemId` the prism. It holds the Operator's side too:
 * the Focus school and the Operator arcanes, since the Amp goes with the Operator.
 */
export const SavedAmpBuildSchema = SavedWeaponBuildSchema.extend({
  kind: z.literal("amp"),
});

export type SavedAmpBuild = z.infer<typeof SavedAmpBuildSchema>;

/**
 * A saved Railjack build (V0.6 step 18), with `itemId` "railjack". Its slots are the Plexus's,
 * and `configuration.railjack` holds the components and armaments.
 */
export const SavedRailjackBuildSchema = SavedWeaponBuildSchema.extend({
  kind: z.literal("railjack"),
});

export type SavedRailjackBuild = z.infer<typeof SavedRailjackBuildSchema>;

/** Any saved build. Use `buildKind` to tell them apart. */
export type SavedBuild =
  | SavedWarframeBuild
  | SavedWeaponBuild
  | SavedCompanionBuild
  | SavedArchwingBuild
  | SavedNecramechBuild
  | SavedKDriveBuild
  | SavedAmpBuild
  | SavedRailjackBuild;

export function buildKind(build: SavedBuild): BuildKind {
  return "kind" in build ? build.kind : "warframe";
}

/** The Warframe, weapon or companion a saved build is for. */
export function buildItemId(build: SavedBuild): string {
  return "kind" in build ? build.itemId : build.warframeId;
}

/**
 * The editable part of a build: what the user controls. The save service adds
 * id, owner, versions, validation and timestamps; Firestore rules check them.
 */
export const SaveBuildRequestSchema = SavedWarframeBuildSchema.pick({
  name: true,
  warframeId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveBuildRequest = z.infer<typeof SaveBuildRequestSchema>;

export const SaveWeaponBuildRequestSchema = SavedWeaponBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveWeaponBuildRequest = z.infer<typeof SaveWeaponBuildRequestSchema>;

export const SaveCompanionBuildRequestSchema = SavedCompanionBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveCompanionBuildRequest = z.infer<typeof SaveCompanionBuildRequestSchema>;

export const SaveArchwingBuildRequestSchema = SavedArchwingBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveArchwingBuildRequest = z.infer<typeof SaveArchwingBuildRequestSchema>;

export const SaveNecramechBuildRequestSchema = SavedNecramechBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveNecramechBuildRequest = z.infer<typeof SaveNecramechBuildRequestSchema>;

export const SaveKDriveBuildRequestSchema = SavedKDriveBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveKDriveBuildRequest = z.infer<typeof SaveKDriveBuildRequestSchema>;

export const SaveAmpBuildRequestSchema = SavedAmpBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveAmpBuildRequest = z.infer<typeof SaveAmpBuildRequestSchema>;

export const SaveRailjackBuildRequestSchema = SavedRailjackBuildSchema.pick({
  name: true,
  kind: true,
  itemId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveRailjackBuildRequest = z.infer<typeof SaveRailjackBuildRequestSchema>;
