import { archwings, companions, necramechs, warframes, weapons } from "@cephalon-forge/game-data";
import type { LoadoutSlot } from "@cephalon-forge/shared";

export interface MakerItem {
  id: string;
  name: string;
}

export type MakerItems = Record<LoadoutSlot, MakerItem[]>;

const sorted = (list: MakerItem[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));
const pick = (x: { id: string; name: string }) => ({ id: x.id, name: x.name });

/** Server only: what the loadout maker can make, slot by slot, by name. */
export function makerItems(): MakerItems {
  const forSlot = (slot: string) => weapons.filter((w) => !w.companion && w.slot === slot);
  return {
    warframe: sorted(warframes.map(pick)),
    primary: sorted(forSlot("primary").map(pick)),
    secondary: sorted(forSlot("secondary").map(pick)),
    melee: sorted(forSlot("melee").map(pick)),
    heavyWeapon: sorted(forSlot("arch-gun").map(pick)),
    companion: sorted(companions.map(pick)),
    companionWeapon: sorted(weapons.filter((w) => w.companion).map(pick)),
    archwing: sorted(archwings.map(pick)),
    archGun: sorted(forSlot("arch-gun").map(pick)),
    archMelee: sorted(forSlot("arch-melee").map(pick)),
    necramech: sorted(necramechs.map(pick)),
    // No K-Drive builds are made: tricks and feel can't be scored fairly.
    kdrive: [],
    // Amps are made on their own builder page, where the goal can be chosen.
    operator: [],
    // No Railjack builds are made: most Plexus mods are conditional and components are rolls.
    railjack: [],
  };
}
