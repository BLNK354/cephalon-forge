/*
 * Which listed mods a player can have. The data source lists copies of some mods from other
 * source paths (Flawed, "Intermediate" and "Expert" copies with other ranks and values), and
 * one internal mod under a real mod's name. Pickers and the build makers use one entry per
 * in-game mod.
 */

/** Mod ids the data source lists that aren't mods a player can equip. */
export const NOT_IN_GAME_MOD_IDS: ReadonlySet<string> = new Set([
  // An internal heavy-attack mod listed under Pressure Point's name (+200% at rank 10).
  "pressure-point-weaponmeleedamageonheavykillmod",
]);

/** Standard mods, and other copies only where no standard mod has that name. */
export function playerMods<T extends { id: string; name: string; sourceVariant: string }>(
  list: Iterable<T>,
): T[] {
  const all = [...list].filter((m) => !NOT_IN_GAME_MOD_IDS.has(m.id));
  const standardNames = new Set(
    all.filter((m) => m.sourceVariant === "standard").map((m) => m.name),
  );
  return all.filter((m) => m.sourceVariant === "standard" || !standardNames.has(m.name));
}
