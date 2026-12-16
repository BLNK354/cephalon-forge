import { mods, warframes } from "@cephalon-forge/game-data";

/*
 * Turning the names the AI wrote back into game ids. The AI only ever returns names;
 * anything that doesn't match the game data exactly is reported, never guessed.
 */

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

const warframeIds = new Map(warframes.map((w) => [key(w.name), { id: w.id, name: w.name }]));

export interface Named {
  id: string;
  name: string;
}

const modIds = new Map<string, Named>();
// Beginner copies share a name with the real mod: the real one wins.
for (const mod of [...mods].sort(
  (a, b) => Number(a.sourceVariant === "beginner") - Number(b.sourceVariant === "beginner"),
)) {
  if (!modIds.has(key(mod.name))) modIds.set(key(mod.name), { id: mod.id, name: mod.name });
}

export const WARFRAME_NAMES = warframes.map((w) => w.name);

export const findWarframe = (name: string): Named | null => warframeIds.get(key(name)) ?? null;

/** The mods the names match, and the names that match none. */
export function findMods(names: readonly string[]): { found: Named[]; unknown: string[] } {
  const found: Named[] = [];
  const unknown: string[] = [];
  for (const name of names) {
    const mod = modIds.get(key(name));
    if (mod) {
      if (!found.some((m) => m.id === mod.id)) found.push(mod);
    } else if (name.trim()) unknown.push(name.trim().slice(0, 60));
  }
  return { found, unknown };
}
