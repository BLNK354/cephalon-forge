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

/** What a weapon build is for (V0.6). Scores for these live in the engine's weapon-score.ts. */
export const WEAPON_GOALS = {
  sustained: "Sustained damage",
  burst: "Burst damage",
  critical: "Critical hits",
  status: "Status effects",
  comfort: "Comfort",
} as const;

export type WeaponBuildGoal = keyof typeof WEAPON_GOALS;
export type BuildContent = keyof typeof BUILD_CONTENT;
export type ReportReason = keyof typeof REPORT_REASONS;
export type PublishVisibility = (typeof PUBLISH_VISIBILITIES)[number];

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string];

export const DESCRIPTION_MAX = 1000;
export const REPORT_DETAILS_MAX = 500;
export const COMMENT_MAX = 1000;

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
  basedOn: true,
  remix: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  ...PublishDetailsSchema.shape,
  authorId: SavedWarframeBuildSchema.shape.ownerId,
  /** For filtering lists. Pages show the engine's own count. */
  formaCount: z.number().int().min(0).max(20),
  /** What text search looks at (see `searchTerms`). Missing on builds shared before search. */
  terms: z.array(z.string()).optional(),
  likeCount: z.number().int().min(0).default(0),
  /** Chosen by a moderator. Goes away when the author updates the shared copy. */
  picked: z.boolean().default(false),
});

export type PublishedBuild = z.infer<typeof PublishedBuildSchema>;

const TERM_MIN = 2;
const TERM_MAX = 15;
export const TERMS_MAX = 150;

/** Words of a text for searching: lower case, no accents, at least two characters. */
export function searchWords(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= TERM_MIN)
    .map((w) => w.slice(0, TERM_MAX));
}

/**
 * Every beginning of every word, because Firestore can only match whole list
 * entries: "Saryn" gives sa, sar, sary and saryn, so typing "sar" finds it.
 */
export function searchTerms(...texts: string[]): string[] {
  const terms = new Set<string>();
  for (const word of texts.flatMap(searchWords)) {
    for (let n = TERM_MIN; n <= word.length; n++) terms.add(word.slice(0, n));
  }
  return [...terms].slice(0, TERMS_MAX);
}
