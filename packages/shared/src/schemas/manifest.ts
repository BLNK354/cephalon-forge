import { z } from "zod";

/**
 * Manifest for one published, immutable game-data release (see master plan §9).
 * The catalog files themselves get their schemas in Milestone B, once the
 * source data has been inspected.
 */
export const GameDataManifestSchema = z.object({
  /** Our own release id, e.g. "v1". */
  version: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  /** Game version as reported by the source. Never hardcoded without verification. */
  gameVersion: z.string().min(1),
  publishedAt: z.iso.datetime(),
  source: z.object({
    dataset: z.string().min(1),
    sourceVersion: z.string().min(1),
    license: z.string().min(1),
    attribution: z.string().min(1),
  }),
  /** Logical file name → path relative to the release folder. */
  files: z.record(z.string(), z.string().min(1)),
  /** Record count per logical file, for quick sanity checks. */
  counts: z.record(z.string(), z.number().int().nonnegative()).optional(),
  /** SHA-256 of each raw source file this release was built from. */
  rawSnapshot: z
    .array(z.object({ file: z.string(), url: z.url(), sha256: z.string().length(64) }))
    .optional(),
});

export type GameDataManifest = z.infer<typeof GameDataManifestSchema>;

/** Firestore `system/gameDataCurrent`: points the app at the active release. */
export const GameDataPointerSchema = z.object({
  currentVersion: z.string().min(1),
  updatedAt: z.number().int().nonnegative(),
});

export type GameDataPointer = z.infer<typeof GameDataPointerSchema>;
