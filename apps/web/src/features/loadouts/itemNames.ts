import {
  ampParts,
  archwings,
  companions,
  kdrives,
  necramechs,
  railjacks,
  warframes,
  weapons,
} from "@cephalon-forge/game-data";
import { ampName } from "@/features/operator/ampName";
import type { ItemNames } from "./fits";

/** Server only: the names the loadout editor shows builds with. */
export function loadoutItemNames(): ItemNames {
  return {
    warframe: Object.fromEntries(warframes.map((w) => [w.id, w.name])),
    weapon: Object.fromEntries(weapons.map((w) => [w.id, w.name])),
    companion: Object.fromEntries(companions.map((c) => [c.id, c.name])),
    archwing: Object.fromEntries(archwings.map((a) => [a.id, a.name])),
    necramech: Object.fromEntries(necramechs.map((n) => [n.id, n.name])),
    kdrive: Object.fromEntries(kdrives.map((k) => [k.id, k.name])),
    amp: Object.fromEntries(
      ampParts.filter((p) => p.part === "prism").map((p) => [p.id, ampName(p.name)]),
    ),
    railjack: Object.fromEntries(railjacks.map((r) => [r.id, r.name])),
    companionWeaponIds: weapons.filter((w) => w.companion).map((w) => w.id),
  };
}
