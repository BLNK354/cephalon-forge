import type { Mod } from "@cephalon-forge/shared";

const VARIANT_PREFIX = /^(primed|umbral|archon|flawed)\s+/i;

/**
 * Groups a mod with its variants (Flow, Primed Flow, Archon Flow, Umbral
 * Vitality/Vitality, and same-named source copies). Two mods in the same
 * family can't be equipped together.
 */
export function modFamily(mod: Pick<Mod, "name">): string {
  return mod.name.replace(VARIANT_PREFIX, "").trim().toLowerCase();
}
