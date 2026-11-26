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

/** V0.1 only allows private builds. "public" arrives with V0.2 moderation. */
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

  visibility: BuildVisibilitySchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type SavedWarframeBuild = z.infer<typeof SavedWarframeBuildSchema>;

/** What a client sends to the save operation. The server sets id, owner and timestamps. */
export const SaveBuildRequestSchema = SavedWarframeBuildSchema.pick({
  name: true,
  warframeId: true,
  gameDataVersion: true,
  configuration: true,
});

export type SaveBuildRequest = z.infer<typeof SaveBuildRequestSchema>;
