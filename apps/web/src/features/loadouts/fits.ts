import {
  buildItemId,
  buildKind,
  type BuildKind,
  type LoadoutSlot,
  type SavedBuild,
} from "@cephalon-forge/shared";

/**
 * Names of every Warframe, weapon, companion, Archwing, Necramech, K-Drive, Amp prism and the
 * Railjack, by id.
 */
export interface ItemNames {
  warframe: Record<string, string>;
  weapon: Record<string, string>;
  companion: Record<string, string>;
  archwing: Record<string, string>;
  necramech: Record<string, string>;
  kdrive: Record<string, string>;
  amp: Record<string, string>;
  railjack: Record<string, string>;
  /** Weapons only companions use (sentinel and beast weapons). */
  companionWeaponIds: string[];
  /** Everything that can go in each slot, by id, sorted by name. */
  slotItems: Record<LoadoutSlot, string[]>;
}

/**
 * The kind of build a slot holds, for its builder page, art and names. Companion weapons are
 * saved as primary or melee builds; any weapon kind opens the same weapon builder.
 */
export function slotKind(slot: LoadoutSlot): BuildKind {
  switch (slot) {
    case "warframe":
    case "primary":
    case "secondary":
    case "melee":
    case "companion":
    case "archwing":
    case "necramech":
    case "railjack":
      return slot;
    case "companionWeapon":
      return "primary";
    case "heavyWeapon":
    case "archGun":
      return "arch-gun";
    case "archMelee":
      return "arch-melee";
    case "kdrive":
      return "k-drive";
    case "operator":
      return "amp";
  }
}

/** Whether a saved build can go in a loadout slot. */
export function fitsSlot(build: SavedBuild, slot: LoadoutSlot, companionWeapons: Set<string>) {
  const kind = buildKind(build);
  // Companion weapons are saved as primary, secondary or melee builds; they go in their own slot.
  const companionWeapon = companionWeapons.has(buildItemId(build));
  switch (slot) {
    case "warframe":
    case "companion":
    case "archwing":
    case "necramech":
      return kind === slot;
    case "kdrive":
      return kind === "k-drive";
    case "operator":
      return kind === "amp";
    case "railjack":
      return kind === "railjack";
    // The same arch-gun build works in either slot; the heavy weapon counts its heavy weapon stats.
    case "heavyWeapon":
    case "archGun":
      return kind === "arch-gun";
    case "archMelee":
      return kind === "arch-melee";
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
    kind === "warframe"
      ? names.warframe
      : kind === "companion"
        ? names.companion
        : kind === "archwing"
          ? names.archwing
          : kind === "necramech"
            ? names.necramech
            : kind === "k-drive"
              ? names.kdrive
              : kind === "amp"
                ? names.amp
                : kind === "railjack"
                  ? names.railjack
                  : names.weapon;
  return map[itemId] ?? itemId;
}
