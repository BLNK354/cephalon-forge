import { z } from "zod";
import { BuildConfigurationSchema, BuildKindSchema } from "./build";

/*
 * Loadouts (V0.6, step 11): a name and the player's saved builds for each piece. A loadout
 * points at builds, so changing a build changes every loadout that uses it. Sharing one
 * publishes a copy of each build inside it, so the shared loadout stays as it was shared.
 */

const Id = z.string().min(1).max(128);

/** A loadout's pieces, in the order they're shown. Later phases add Archwing and more. */
export const LOADOUT_SLOTS = [
  "warframe",
  "primary",
  "secondary",
  "melee",
  "companion",
  "companionWeapon",
] as const;

export type LoadoutSlot = (typeof LOADOUT_SLOTS)[number];

export const LOADOUT_SLOT_LABELS: Record<LoadoutSlot, string> = {
  warframe: "Warframe",
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  companion: "Companion",
  companionWeapon: "Companion weapon",
};

/** Saved build id for each piece. Pieces left out are empty. */
export const LoadoutBuildsSchema = z.partialRecord(z.enum(LOADOUT_SLOTS), Id);
export type LoadoutBuilds = z.infer<typeof LoadoutBuildsSchema>;

export const LOADOUT_NAME_MAX = 80;

export const LoadoutSchema = z.object({
  id: Id,
  ownerId: Id,
  name: z.string().trim().min(1).max(LOADOUT_NAME_MAX),
  builds: LoadoutBuildsSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type Loadout = z.infer<typeof LoadoutSchema>;

/** What the player edits; the service adds the rest. */
export const SaveLoadoutRequestSchema = LoadoutSchema.pick({ name: true, builds: true });
export type SaveLoadoutRequest = z.infer<typeof SaveLoadoutRequestSchema>;

/** A copy of one saved build, as it was when the loadout was shared. */
export const PublishedLoadoutPieceSchema = z.object({
  buildId: Id,
  kind: BuildKindSchema,
  /** The Warframe, weapon or companion. */
  itemId: Id,
  name: z.string().trim().min(1).max(80),
  gameDataVersion: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  calculationVersion: z.string().min(1),
  configuration: BuildConfigurationSchema,
});

export type PublishedLoadoutPiece = z.infer<typeof PublishedLoadoutPieceSchema>;

/** A shared loadout, named after the loadout. Anyone with the link can see it. */
export const PublishedLoadoutSchema = z.object({
  id: Id,
  authorId: Id,
  name: z.string().trim().min(1).max(LOADOUT_NAME_MAX),
  pieces: z.partialRecord(z.enum(LOADOUT_SLOTS), PublishedLoadoutPieceSchema),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type PublishedLoadout = z.infer<typeof PublishedLoadoutSchema>;
