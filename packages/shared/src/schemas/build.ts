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

export const BuildConfigurationSchema = z.object({
  /** Orokin Reactor installed (doubles base mod capacity). */
  orokinReactor: z.boolean(),
  slots: z.array(ModSlotSchema).max(32),
  shards: z.array(ShardSlotSchema).max(16),
  arcanes: z.array(ArcaneSlotSchema).max(8),
});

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
