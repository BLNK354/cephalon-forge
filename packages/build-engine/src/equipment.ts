import { isArchSlot, type Weapon, type WeaponSlot } from "@cephalon-forge/shared";
import { ARCANE_SLOTS, SHARD_SLOTS } from "./extras";
import { NORMAL_SLOT_COUNT } from "./slots";

/** Kinds of equipment the engine can build. */
export type EquipmentKind =
  "warframe" | WeaponSlot | "companion" | "archwing" | "necramech" | "k-drive";

export interface EquipmentKindInfo {
  label: string;
  /** The slot that adds capacity: a Warframe's aura or a melee weapon's stance. */
  specialSlot: "aura" | "stance" | null;
  normalSlots: number;
  exilusSlot: boolean;
  arcaneSlots: readonly string[];
  shardSlots: readonly string[];
  /** The item that doubles base capacity, stored as `orokinReactor` in a configuration. */
  capacityDoubler: "Orokin Reactor" | "Orokin Catalyst";
}

export const WEAPON_ARCANE_SLOTS: readonly string[] = ["arcane-1"];

const WEAPON_BASE = {
  normalSlots: NORMAL_SLOT_COUNT,
  exilusSlot: true,
  arcaneSlots: WEAPON_ARCANE_SLOTS,
  shardSlots: [],
  capacityDoubler: "Orokin Catalyst",
} as const;

export const EQUIPMENT_KINDS: Record<EquipmentKind, EquipmentKindInfo> = {
  warframe: {
    label: "Warframe",
    specialSlot: "aura",
    normalSlots: NORMAL_SLOT_COUNT,
    exilusSlot: true,
    arcaneSlots: ARCANE_SLOTS,
    shardSlots: SHARD_SLOTS,
    capacityDoubler: "Orokin Reactor",
  },
  primary: { label: "Primary weapon", specialSlot: null, ...WEAPON_BASE },
  secondary: { label: "Secondary weapon", specialSlot: null, ...WEAPON_BASE },
  melee: { label: "Melee weapon", specialSlot: "stance", ...WEAPON_BASE },
  /**
   * Arch-guns and arch-melee: 8 mod slots, no Exilus or stance
   * (https://wiki.warframe.com/w/Archgun, https://wiki.warframe.com/w/Archmelee). Arch-guns'
   * two arcane slots, which take a primary and a secondary arcane, aren't built yet.
   */
  "arch-gun": {
    ...WEAPON_BASE,
    label: "Arch-gun",
    specialSlot: null,
    exilusSlot: false,
    arcaneSlots: [],
  },
  "arch-melee": {
    ...WEAPON_BASE,
    label: "Arch-melee",
    specialSlot: null,
    exilusSlot: false,
    arcaneSlots: [],
  },
  /** 8 mod slots and a Reactor; no aura, Exilus, arcanes or shards (https://wiki.warframe.com/w/Archwing). */
  archwing: {
    label: "Archwing",
    specialSlot: null,
    normalSlots: NORMAL_SLOT_COUNT,
    exilusSlot: false,
    arcaneSlots: [],
    shardSlots: [],
    capacityDoubler: "Orokin Reactor",
  },
  /**
   * 12 mod slots and a Reactor; no aura, Exilus, arcanes or shards
   * (https://wiki.warframe.com/w/Necramech, "Ranking and Modding").
   */
  necramech: {
    label: "Necramech",
    specialSlot: null,
    normalSlots: 12,
    exilusSlot: false,
    arcaneSlots: [],
    shardSlots: [],
    capacityDoubler: "Orokin Reactor",
  },
  /** 8 mod slots and a Reactor, like an Archwing (https://wiki.warframe.com/w/Mod). */
  "k-drive": {
    label: "K-Drive",
    specialSlot: null,
    normalSlots: NORMAL_SLOT_COUNT,
    exilusSlot: false,
    arcaneSlots: [],
    shardSlots: [],
    capacityDoubler: "Orokin Reactor",
  },
  /** Sentinels and beasts: 10 mod slots, no aura, Exilus or arcanes (Companions page). */
  companion: {
    label: "Companion",
    specialSlot: null,
    normalSlots: 10,
    exilusSlot: false,
    arcaneSlots: [],
    shardSlots: [],
    capacityDoubler: "Orokin Reactor",
  },
};

type CompanionWeaponInfo = Pick<Weapon, "slot" | "companion">;

/** Companion weapons and arch weapons have no Exilus slot (https://wiki.warframe.com/w/Sentinel). */
export function hasExilusSlot(weapon: CompanionWeaponInfo): boolean {
  return !weapon.companion && !isArchSlot(weapon.slot);
}

/** Melee weapons take a stance; beast claws a posture there; sentinels' glaives neither. */
export function hasStanceSlot(weapon: CompanionWeaponInfo): boolean {
  return weapon.slot === "melee" && weapon.companion !== "robotic";
}

/** Companion weapons can't equip arcanes; arch-guns' arcane slots aren't built yet. */
/** Kitguns and Zaws have a second arcane slot for their own arcanes (modular-weapon.ts). */
const MODULAR_WEAPON_ARCANE_SLOTS: readonly string[] = [...WEAPON_ARCANE_SLOTS, "arcane-modular"];

export function weaponArcaneSlots(
  weapon: CompanionWeaponInfo & { modular?: Weapon["modular"] },
): readonly string[] {
  if (weapon.companion || isArchSlot(weapon.slot)) return [];
  return weapon.modular ? MODULAR_WEAPON_ARCANE_SLOTS : WEAPON_ARCANE_SLOTS;
}

/**
 * An arch-gun as a heavy weapon in normal missions: the same mods, with its "atmosphere" class
 * and stats (https://wiki.warframe.com/w/Archgun, "Atmospheric"). Other weapons stay as they are.
 */
export function asHeavyWeapon(weapon: Weapon): Weapon {
  if (!weapon.atmosphere) return weapon;
  return {
    ...weapon,
    className: weapon.atmosphere.className,
    stats: weapon.atmosphere.stats,
    attacks: weapon.atmosphere.attacks,
  };
}

/** Beast claws come with an Orokin Catalyst installed (https://wiki.warframe.com/w/Kavat). */
export function hasBuiltInCatalyst(weapon: CompanionWeaponInfo): boolean {
  return weapon.companion === "beast";
}

export function equipmentKindOf(weapon: Pick<Weapon, "slot">): EquipmentKind {
  return weapon.slot;
}
