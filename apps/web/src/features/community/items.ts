import type { BuildKind } from "@cephalon-forge/shared";
import type { ArtFolder } from "@/lib/gameArt";

/*
 * Where a build of each kind lives. Shared builds are Warframe or weapon builds; these keep
 * the two apart without loading any game data, so browsers can use them too.
 */

/** Opens a build of this kind in its builder. */
export function builderPath(kind: BuildKind, itemId: string): string {
  if (kind === "warframe") return `/builder/${itemId}`;
  if (kind === "companion") return `/builder/companion/${itemId}`;
  if (kind === "archwing") return `/builder/archwing/${itemId}`;
  if (kind === "necramech") return `/builder/necramech/${itemId}`;
  if (kind === "k-drive") return `/builder/k-drive/${itemId}`;
  if (kind === "amp") return `/builder/amp/${itemId}`;
  if (kind === "railjack") return `/builder/railjack/${itemId}`;
  return `/builder/weapon/${itemId}`;
}

/** The Warframe's or weapon's own page. */
export function itemPagePath(kind: BuildKind, itemId: string): string {
  if (kind === "warframe") return `/warframes/${itemId}`;
  if (kind === "companion") return `/builder/companion/${itemId}`;
  if (kind === "archwing") return `/builder/archwing/${itemId}`;
  if (kind === "necramech") return `/builder/necramech/${itemId}`;
  if (kind === "k-drive") return `/builder/k-drive/${itemId}`;
  if (kind === "amp") return `/builder/amp/${itemId}`;
  if (kind === "railjack") return `/builder/railjack/${itemId}`;
  return `/weapons/${itemId}`;
}

export function artFolderFor(kind: BuildKind): ArtFolder {
  if (kind === "warframe") return "warframes";
  if (kind === "companion") return "companions";
  if (kind === "archwing") return "archwings";
  if (kind === "necramech") return "necramechs";
  if (kind === "k-drive") return "kdrives";
  if (kind === "amp") return "amp-parts";
  if (kind === "railjack") return "railjacks";
  return "weapons";
}

export const KIND_LABEL: Record<BuildKind, string> = {
  warframe: "Warframe",
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  "arch-gun": "Arch-gun",
  "arch-melee": "Arch-melee",
  companion: "Companion",
  archwing: "Archwing",
  necramech: "Necramech",
  "k-drive": "K-Drive",
  amp: "Amp",
  railjack: "Railjack",
};
