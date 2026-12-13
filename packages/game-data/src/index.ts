import type {
  Ability,
  Arcane,
  GameDataManifest,
  Mod,
  Shard,
  Warframe,
} from "@cephalon-forge/shared";
import { currentRelease } from "./current.generated";

/**
 * Typed access to the current published release. The files were validated
 * against the shared schemas when they were built and published, and again
 * by this package's tests, so they're cast rather than re-parsed at runtime.
 */
export const manifest = currentRelease.manifest as unknown as GameDataManifest;
export const warframes = currentRelease.warframes as unknown as Warframe[];
export const abilities = currentRelease.abilities as unknown as Ability[];
export const mods = currentRelease.mods as unknown as Mod[];
export const arcanes = currentRelease.arcanes as unknown as Arcane[];
export const shards = currentRelease.shards as unknown as Shard[];

const warframeById = new Map(warframes.map((w) => [w.id, w]));
const abilityById = new Map(abilities.map((a) => [a.id, a]));

export function getWarframe(id: string): Warframe | undefined {
  return warframeById.get(id);
}

export function getAbility(id: string): Ability | undefined {
  return abilityById.get(id);
}

/** Other variants in the same family, e.g. Saryn ↔ Saryn Prime. */
export function getVariants(warframe: Warframe): Warframe[] {
  return warframes.filter((w) => w.familyId === warframe.familyId && w.id !== warframe.id);
}

/** Mods that name this Warframe (or its family) as their only target, e.g. augments. */
export function getSpecificMods(warframe: Warframe): Mod[] {
  return mods.filter(
    (m) =>
      m.compatibility.kind === "warframe-specific" &&
      m.compatibility.warframeIds.includes(warframe.id),
  );
}
