import { z } from "zod";
import { BuildConfigurationSchema, BuildKindSchema } from "./build";

/*
 * Loadouts (V0.6, step 11): a name and the player's saved builds for each piece. A loadout
 * points at builds, so changing a build changes every loadout that uses it. Sharing one
 * publishes a copy of each build inside it, so the shared loadout stays as it was shared.
 */

const Id = z.string().min(1).max(128);

/**
 * A loadout's pieces, in the order they're shown. The heavy weapon is an arch-gun used in
 * normal missions; the Archwing carries its own arch-gun and arch-melee (V0.6, step 13). A
 * Necramech (step 14) fights with the heavy weapon, so it has no weapon piece of its own. The
 * Operator piece (step 17) is an Amp build, which also holds the Focus school and Operator arcanes.
 * The Railjack piece (step 18) is a Railjack build.
 */
export const LOADOUT_SLOTS = [
  "warframe",
  "primary",
  "secondary",
  "melee",
  "heavyWeapon",
  "companion",
  "companionWeapon",
  "archwing",
  "archGun",
  "archMelee",
  "necramech",
  "kdrive",
  "operator",
  "railjack",
] as const;

/**
 * A shared loadout keeps these pieces in its own document and the rest in a second one
 * (`publishedLoadouts/{id}/more/pieces`): the rules read each piece's saved build, and one
 * write may read only ten documents.
 */
export const LOADOUT_MAIN_SLOTS = [
  "warframe",
  "primary",
  "secondary",
  "melee",
  "companion",
  "companionWeapon",
] as const;
export const LOADOUT_MORE_SLOTS = [
  "heavyWeapon",
  "archwing",
  "archGun",
  "archMelee",
  "necramech",
  "kdrive",
  "operator",
  "railjack",
] as const;

export type LoadoutSlot = (typeof LOADOUT_SLOTS)[number];

export const LOADOUT_SLOT_LABELS: Record<LoadoutSlot, string> = {
  warframe: "Warframe",
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  heavyWeapon: "Heavy weapon",
  companion: "Companion",
  companionWeapon: "Companion weapon",
  archwing: "Archwing",
  archGun: "Arch-gun",
  archMelee: "Arch-melee",
  necramech: "Necramech",
  kdrive: "K-Drive",
  operator: "Operator and Amp",
  railjack: "Railjack",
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

/** What the loadout summary route takes: each piece's kind, item and mods. */
export const LoadoutSummaryRequestSchema = z.object({
  pieces: z.partialRecord(
    z.enum(LOADOUT_SLOTS),
    z.object({ kind: BuildKindSchema, itemId: Id, configuration: BuildConfigurationSchema }),
  ),
});

/*
 * Making a whole loadout for one goal (V0.6, step 12). Each goal stands for one goal per
 * piece; the build engine's loadout-generate.ts says which, and why.
 */
export const LOADOUT_GOALS = {
  general: "All-round",
  survival: "Survival",
  "weapon-damage": "Weapon damage",
  "ability-damage": "Ability damage",
  farming: "Farming",
  speed: "Speed",
  endurance: "Long missions",
} as const;

export type LoadoutGoal = keyof typeof LOADOUT_GOALS;

/** What the loadout maker takes: the item for each slot to fill, the goal and the Forma limit. */
export const MakeLoadoutRequestSchema = z.object({
  goal: z.enum(Object.keys(LOADOUT_GOALS) as [LoadoutGoal, ...LoadoutGoal[]]),
  items: z.partialRecord(z.enum(LOADOUT_SLOTS), Id),
  maxForma: z.number().int().min(0).max(10),
});

export type MakeLoadoutRequest = z.infer<typeof MakeLoadoutRequestSchema>;
