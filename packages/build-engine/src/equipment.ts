import type { Weapon, WeaponSlot } from "@cephalon-forge/shared";
import { ARCANE_SLOTS, SHARD_SLOTS } from "./extras";
import { NORMAL_SLOT_COUNT } from "./slots";

/** Kinds of equipment the engine can build. More arrive with Archwing and others. */
export type EquipmentKind = "warframe" | WeaponSlot | "companion";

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

/** Companion weapons have no Exilus slot (https://wiki.warframe.com/w/Sentinel). */
export function hasExilusSlot(weapon: CompanionWeaponInfo): boolean {
  return !weapon.companion;
}

/** Melee weapons take a stance; beast claws a posture there; sentinels' glaives neither. */
export function hasStanceSlot(weapon: CompanionWeaponInfo): boolean {
  return weapon.slot === "melee" && weapon.companion !== "robotic";
}

/** Companion weapons can't equip arcanes. */
export function weaponArcaneSlots(weapon: CompanionWeaponInfo): readonly string[] {
  return weapon.companion ? [] : WEAPON_ARCANE_SLOTS;
}

/** Beast claws come with an Orokin Catalyst installed (https://wiki.warframe.com/w/Kavat). */
export function hasBuiltInCatalyst(weapon: CompanionWeaponInfo): boolean {
  return weapon.companion === "beast";
}

export function equipmentKindOf(weapon: Pick<Weapon, "slot">): EquipmentKind {
  return weapon.slot;
}
