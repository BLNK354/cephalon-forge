import type { BuildKind } from "@cephalon-forge/shared";
import type { ArtFolder } from "@/lib/gameArt";

/*
 * Where a build of each kind lives. Shared builds are Warframe or weapon builds; these keep
 * the two apart without loading any game data, so browsers can use them too.
 */

/** Opens a build of this kind in its builder. */
export function builderPath(kind: BuildKind, itemId: string): string {
  return kind === "warframe" ? `/builder/${itemId}` : `/builder/weapon/${itemId}`;
}

/** The Warframe's or weapon's own page. */
export function itemPagePath(kind: BuildKind, itemId: string): string {
  if (kind === "warframe") return `/warframes/${itemId}`;
  if (kind === "companion") return `/builder/companion/${itemId}`;
  return `/weapons/${itemId}`;
}

export function artFolderFor(kind: BuildKind): ArtFolder {
  if (kind === "warframe") return "warframes";
  if (kind === "companion") return "companions";
  return "weapons";
}

export const KIND_LABEL: Record<BuildKind, string> = {
  warframe: "Warframe",
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  companion: "Companion",
};
