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
import type { LoadoutSlot } from "@cephalon-forge/shared";
import type { ItemNames } from "./fits";

const byName = (items: { id: string; name: string }[]) =>
  [...items].sort((a, b) => a.name.localeCompare(b.name)).map((i) => i.id);

/** Server only: the names the loadout editor shows builds with. */
export function loadoutItemNames(): ItemNames {
  const prisms = ampParts
    .filter((p) => p.part === "prism")
    .map((p) => ({ id: p.id, name: ampName(p.name) }));
  const slotWeapons = (slot: string) => weapons.filter((w) => w.slot === slot && !w.companion);
  const archGuns = byName(weapons.filter((w) => w.slot === "arch-gun"));
  const slotItems: Record<LoadoutSlot, string[]> = {
    warframe: byName(warframes),
    primary: byName(slotWeapons("primary")),
    secondary: byName(slotWeapons("secondary")),
    melee: byName(slotWeapons("melee")),
    heavyWeapon: archGuns,
    companion: byName(companions),
    companionWeapon: byName(weapons.filter((w) => w.companion)),
    archwing: byName(archwings),
    archGun: archGuns,
    archMelee: byName(weapons.filter((w) => w.slot === "arch-melee")),
    necramech: byName(necramechs),
    kdrive: byName(kdrives),
    operator: byName(prisms),
    railjack: byName(railjacks),
  };
  return {
    warframe: Object.fromEntries(warframes.map((w) => [w.id, w.name])),
    weapon: Object.fromEntries(weapons.map((w) => [w.id, w.name])),
    companion: Object.fromEntries(companions.map((c) => [c.id, c.name])),
    archwing: Object.fromEntries(archwings.map((a) => [a.id, a.name])),
    necramech: Object.fromEntries(necramechs.map((n) => [n.id, n.name])),
    kdrive: Object.fromEntries(kdrives.map((k) => [k.id, k.name])),
    amp: Object.fromEntries(prisms.map((p) => [p.id, p.name])),
    railjack: Object.fromEntries(railjacks.map((r) => [r.id, r.name])),
    companionWeaponIds: weapons.filter((w) => w.companion).map((w) => w.id),
    slotItems,
  };
}
