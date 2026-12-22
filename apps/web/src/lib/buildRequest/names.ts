import { playerMods } from "@cephalon-forge/build-engine";
import {
  archwings,
  companions,
  mods,
  necramechs,
  warframes,
  weaponMods,
  weapons,
} from "@cephalon-forge/game-data";

/*
 * Turning the names the AI wrote back into game ids. The AI only ever returns names;
 * anything that doesn't match the game data exactly is reported, never guessed.
 */

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export interface Named {
  id: string;
  name: string;
}

const byName = (list: Named[]) => {
  const map = new Map<string, Named>();
  for (const item of list) if (!map.has(key(item.name))) map.set(key(item.name), item);
  return map;
};

const warframeIds = byName(warframes.map((w) => ({ id: w.id, name: w.name })));
const weaponIds = byName(weapons.map((w) => ({ id: w.id, name: w.name })));
// One entry per in-game mod, as the builders' pickers show them.
const modIds = {
  warframe: byName(playerMods(mods).map((m) => ({ id: m.id, name: m.name }))),
  weapon: byName(playerMods(weaponMods).map((m) => ({ id: m.id, name: m.name }))),
};

const companionIds = byName(companions.map((c) => ({ id: c.id, name: c.name })));

export const WARFRAME_NAMES = warframes.map((w) => w.name);
export const COMPANION_NAMES = companions.map((c) => c.name);

export const findCompanion = (name: string): Named | null => companionIds.get(key(name)) ?? null;

const archwingIds = byName(archwings.map((a) => ({ id: a.id, name: a.name })));
export const ARCHWING_NAMES = archwings.map((a) => a.name);
export const findArchwing = (name: string): Named | null => archwingIds.get(key(name)) ?? null;

const necramechIds = byName(necramechs.map((n) => ({ id: n.id, name: n.name })));
export const NECRAMECH_NAMES = necramechs.map((n) => n.name);
export const findNecramech = (name: string): Named | null =>
  necramechIds.get(key(name)) ?? null;
export const WEAPON_NAMES = weapons.map((w) => w.name);

export const findWarframe = (name: string): Named | null => warframeIds.get(key(name)) ?? null;

/** A weapon by its name. "Soma P" is read as "Soma Prime", as players write it. */
export function findWeapon(name: string): Named | null {
  return weaponIds.get(key(name)) ?? weaponIds.get(key(name.replace(/\s+p$/i, " prime"))) ?? null;
}

/** The mods the names match, and the names that match none. */
export function findMods(
  names: readonly string[],
  kind: keyof typeof modIds = "warframe",
): { found: Named[]; unknown: string[] } {
  const found: Named[] = [];
  const unknown: string[] = [];
  for (const name of names) {
    const mod = modIds[kind].get(key(name));
    if (mod) {
      if (!found.some((m) => m.id === mod.id)) found.push(mod);
    } else if (name.trim()) unknown.push(name.trim().slice(0, 60));
  }
  return { found, unknown };
}
