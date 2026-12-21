import type { WeaponSlot, WeaponType } from "@cephalon-forge/shared";

/**
 * What the source's generic mod targets (`compatName`) mean. Written by hand from the
 * Warframe Wiki's mod pages (https://wiki.warframe.com/w/Mods, read 2026-12-17).
 * Weapon types are DE's own (the source's `type`), so crossbows such as Zhuge, which the
 * game types as rifles, take rifle mods.
 *
 * Targets not listed here are resolved from the data: melee class names through the
 * stance tags, and weapon names through the wiki's weapon families.
 */
export interface WeaponModGroup {
  slot: WeaponSlot;
  /** Null: every weapon in the slot. */
  weaponTypes: WeaponType[] | null;
  anyOfTags?: string[];
  excludedTags?: string[];
}

const RIFLE_TYPES: WeaponType[] = ["rifle", "bow", "sniper", "launcher"];

export const WEAPON_MOD_GROUPS: Record<string, WeaponModGroup> = {
  /** Every primary, shotguns included (Hunter Munitions, Aero Periphery). */
  PRIMARY: { slot: "primary", weaponTypes: null },
  /** Every primary except shotguns: rifles, bows, snipers and launchers. */
  Rifle: { slot: "primary", weaponTypes: RIFLE_TYPES },
  "Rifle (No Aoe)": { slot: "primary", weaponTypes: RIFLE_TYPES, excludedTags: ["AOE"] },
  "Assault Rifle": { slot: "primary", weaponTypes: ["rifle"] },
  Sniper: { slot: "primary", weaponTypes: ["sniper"] },
  Bow: { slot: "primary", weaponTypes: ["bow"] },
  Shotgun: { slot: "primary", weaponTypes: ["shotgun"] },
  /** Weapon-specific in effect; the wiki's tags say which (Adhesive Blast: sticky grenades). */
  Unique: { slot: "primary", weaponTypes: null },
  Pistol: { slot: "secondary", weaponTypes: null },
  "Pistol (No Aoe)": { slot: "secondary", weaponTypes: null, excludedTags: ["AOE"] },
  Thrown: { slot: "secondary", weaponTypes: ["throwing"] },
  Melee: { slot: "melee", weaponTypes: null },
  /** Glaives and other thrown melee weapons. */
  "Thrown Melee": { slot: "melee", weaponTypes: null, anyOfTags: ["THROWN"] },
  /** Every arch-gun, also as a heavy weapon (https://wiki.warframe.com/w/Archgun_Mods). */
  Archgun: { slot: "arch-gun", weaponTypes: null },
  /** Every arch-melee weapon (https://wiki.warframe.com/w/Archmelee_Mods). */
  Archmelee: { slot: "arch-melee", weaponTypes: null },
};

/** Targets that name a weapon differently from the weapon's own name. */
export const WEAPON_MOD_TARGET_ALIASES: Record<string, string> = {
  /** Canticles and Invocations go on the Grimoire. */
  Tome: "Grimoire",
};

/**
 * Tags DE gives weapons that the wiki's weapon tables leave out, but that mods ask for.
 * Derived from the source's own fields. Checked 2026-12-17: semi-auto Cannonade mods
 * (SEMI_AUTO) and glaive mods such as Power Throw (THROWN).
 */
export function derivedWeaponTags(weapon: { trigger: string | null; className: string }): string[] {
  const tags: string[] = [];
  if (weapon.trigger === "Semi") tags.push("SEMI_AUTO");
  if (weapon.className === "Glaive") tags.push("THROWN");
  return tags;
}

/** Normalises a tag as the wiki writes it: "HEAVY SCYTHE_STANCE" → "HEAVYSCYTHE_STANCE". */
export function normalizeTag(tag: string): string {
  return tag.trim().replace(/\s+/g, "").toUpperCase();
}
