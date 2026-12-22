import { MISSING_ART } from "./gameArt.generated";

export type ArtFolder =
  | "warframes"
  | "mods"
  | "arcanes"
  | "shards"
  | "items"
  | "weapons"
  | "weapon-mods"
  | "weapon-arcanes"
  | "weapon-parts"
  | "companions"
  | "companion-mods"
  | "companion-parts"
  | "archwings"
  | "archwing-mods"
  | "necramechs"
  | "necramech-mods"
  | "kdrives"
  | "kdrive-parts"
  | "kdrive-mods"
  | "amp-parts"
  | "operator-arcanes"
  | "railjacks"
  | "plexus-mods"
  | "railjack-armaments";

/**
 * Set NEXT_PUBLIC_GAME_ART=off to run the site without any of Digital Extremes' art.
 * Every place that shows art has a text or shape to fall back on.
 */
const ENABLED = process.env.NEXT_PUBLIC_GAME_ART !== "off";
const missing = new Set(MISSING_ART);

/** URL of an item's art, or null when there is none to show. Files come from `pnpm data:images`. */
export function artUrl(folder: ArtFolder, id: string): string | null {
  return ENABLED && !missing.has(`${folder}/${id}`) ? `/game/${folder}/${id}.webp` : null;
}
