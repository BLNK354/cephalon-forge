import { z } from "zod";
import { SavedWarframeBuildSchema } from "./build";

/*
 * Published builds, public names and reports (V0.2).
 * firestore.rules repeats the ids and limits below; a test keeps the two in step.
 */

/** What a build is for, chosen by its author. */
export const BUILD_GOALS = {
  general: "General use",
  nuke: "Nuke",
  tank: "Tank",
  "ability-spam": "Ability spam",
  "weapon-platform": "Weapon platform",
  support: "Team support",
  farming: "Farming",
  speed: "Speed",
  endurance: "Endurance",
} as const;

/** Where the author plays the build. */
export const BUILD_CONTENT = {
  any: "Any content",
  "star-chart": "Star Chart",
  "steel-path": "Steel Path",
  "archon-hunts": "Archon Hunts",
  arbitrations: "Arbitrations",
  "endurance-runs": "Endurance runs",
  "level-cap": "Level cap",
} as const;

export const REPORT_REASONS = {
  spam: "Spam or advertising",
  offensive: "Offensive or harassing text",
  impersonation: "Pretends to be someone else",
  misleading: "Misleading description",
  other: "Something else",
} as const;

export const PUBLISH_VISIBILITIES = ["public", "unlisted"] as const;

export type BuildGoal = keyof typeof BUILD_GOALS;
export type BuildContent = keyof typeof BUILD_CONTENT;
export type ReportReason = keyof typeof REPORT_REASONS;
export type PublishVisibility = (typeof PUBLISH_VISIBILITIES)[number];

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string];

export const DESCRIPTION_MAX = 1000;
export const REPORT_DETAILS_MAX = 500;

/** Names nobody may take, because they look official. */
export const RESERVED_NAMES = [
  "admin",
  "administrator",
  "moderator",
  "mod",
  "staff",
  "support",
  "official",
  "system",
  "cephalonforge",
  "cephalon-forge",
  "cephalon_forge",
  "digitalextremes",
  "digital-extremes",
  "digital_extremes",
  "warframe",
] as const;

/** Public name: unique, ignoring upper and lower case. */
export const DisplayNameSchema = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters.")
  .max(24, "Use at most 24 characters.")
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    "Use letters, numbers, dots, dashes and underscores, starting with a letter or number.",
  )
  .refine(
    (name) => !(RESERVED_NAMES as readonly string[]).includes(name.toLowerCase()),
    "That name is reserved.",
  );

export const PublishDetailsSchema = z
  .object({
    description: z.string().trim().max(DESCRIPTION_MAX),
    goal: z.enum(keys(BUILD_GOALS)),
    content: z.enum(keys(BUILD_CONTENT)),
    visibility: z.enum(PUBLISH_VISIBILITIES),
  })
  .strict();

export type PublishDetails = z.infer<typeof PublishDetailsSchema>;

/**
 * Public copy of a saved build, stored under the same id. It's separate so that
 * later edits to the saved build stay private until the author publishes again.
 */
export const PublishedBuildSchema = SavedWarframeBuildSchema.pick({
  id: true,
  name: true,
  warframeId: true,
  gameDataVersion: true,
  schemaVersion: true,
  calculationVersion: true,
  configuration: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  ...PublishDetailsSchema.shape,
  authorId: SavedWarframeBuildSchema.shape.ownerId,
  /** For filtering lists. Pages show the engine's own count. */
  formaCount: z.number().int().min(0).max(20),
});

export type PublishedBuild = z.infer<typeof PublishedBuildSchema>;
