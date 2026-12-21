import type { DamageType, Weapon, WeaponSlot, WeaponType } from "@cephalon-forge/shared";

export const SLOT_LABEL: Record<WeaponSlot, string> = {
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  "arch-gun": "Arch-gun",
  "arch-melee": "Arch-melee",
};

/**
 * What kind of companion weapon this is: a robotic weapon (sentinels and MOAs), a Hound
 * weapon or beast claws. Null for the player's own weapons.
 */
export function companionWeaponLabel(
  weapon: Pick<Weapon, "companion" | "compatibilityTags">,
): string | null {
  if (weapon.companion === "beast") return "Beast claws";
  if (weapon.companion !== "robotic") return null;
  return weapon.compatibilityTags.includes("HOUND_WEAPON") ? "Hound weapon" : "Robotic weapon";
}

export const TYPE_LABEL: Record<WeaponType, string> = {
  rifle: "Rifle",
  shotgun: "Shotgun",
  bow: "Bow",
  sniper: "Sniper",
  launcher: "Launcher",
  pistol: "Pistol",
  "dual-pistols": "Dual pistols",
  throwing: "Thrown",
  melee: "Melee",
  "arch-gun": "Arch-gun",
  "arch-melee": "Arch-melee",
};

export const DAMAGE_LABEL: Record<DamageType, string> = {
  impact: "Impact",
  puncture: "Puncture",
  slash: "Slash",
  heat: "Heat",
  cold: "Cold",
  electricity: "Electricity",
  toxin: "Toxin",
  blast: "Blast",
  radiation: "Radiation",
  gas: "Gas",
  magnetic: "Magnetic",
  viral: "Viral",
  corrosive: "Corrosive",
  void: "Void",
  tau: "Tau",
};

/** 0.3 → "30%", 0.125 → "12.5%". */
export function percent(fraction: number): string {
  return `${Number((fraction * 100).toFixed(1))}%`;
}

/** Up to two decimals, without trailing zeros: 2.16667 → "2.17", 15 → "15". */
export function short(value: number): string {
  return String(Number(value.toFixed(2)));
}
