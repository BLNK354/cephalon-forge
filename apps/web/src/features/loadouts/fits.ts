import {
  buildItemId,
  buildKind,
  type BuildKind,
  type LoadoutSlot,
  type SavedBuild,
} from "@cephalon-forge/shared";

/** Names of every Warframe, weapon and companion, by id, for showing builds. */
export interface ItemNames {
  warframe: Record<string, string>;
  weapon: Record<string, string>;
  companion: Record<string, string>;
  /** Weapons only companions use (sentinel and beast weapons). */
  companionWeaponIds: string[];
}

/** Whether a saved build can go in a loadout slot. */
export function fitsSlot(build: SavedBuild, slot: LoadoutSlot, companionWeapons: Set<string>) {
  const kind = buildKind(build);
  // Companion weapons are saved as primary, secondary or melee builds; they go in their own slot.
  const companionWeapon = companionWeapons.has(buildItemId(build));
  switch (slot) {
    case "warframe":
    case "companion":
      return kind === slot;
    case "primary":
    case "secondary":
    case "melee":
      return kind === slot && !companionWeapon;
    case "companionWeapon":
      return companionWeapon;
  }
}

export function itemName(names: ItemNames, kind: BuildKind, itemId: string): string {
  const map =
    kind === "warframe" ? names.warframe : kind === "companion" ? names.companion : names.weapon;
  return map[itemId] ?? itemId;
}
