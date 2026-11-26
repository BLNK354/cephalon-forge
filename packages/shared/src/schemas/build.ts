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

  /** Server-side engine result at save time. Builds may be saved as drafts with problems. */
  validation: z.object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
  }),

  visibility: BuildVisibilitySchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type SavedWarframeBuild = z.infer<typeof SavedWarframeBuildSchema>;

/** What a client sends to create a build. The server sets id, owner, versions and timestamps. */
export const SaveBuildRequestSchema = SavedWarframeBuildSchema.pick({
  name: true,
  warframeId: true,
  gameDataVersion: true,
  configuration: true,
}).strict();

export type SaveBuildRequest = z.infer<typeof SaveBuildRequestSchema>;

export const UpdateBuildRequestSchema = SaveBuildRequestSchema.extend({ buildId: Id }).strict();
export type UpdateBuildRequest = z.infer<typeof UpdateBuildRequestSchema>;

export const DeleteBuildRequestSchema = z.object({ buildId: Id }).strict();
export type DeleteBuildRequest = z.infer<typeof DeleteBuildRequestSchema>;

export interface SaveBuildResponse {
  buildId: string;
  valid: boolean;
}

/** Per-user limit on saved builds, to keep storage and costs bounded. */
export const MAX_BUILDS_PER_USER = 200;
