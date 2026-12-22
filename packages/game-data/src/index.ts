import {
  archwingModFits,
  companionModFits,
  weaponArcaneFits,
  weaponModFits,
  weaponPartFits,
  type Ability,
  type AmpPart,
  type FocusSchool,
  type OperatorArcane,
  type PlexusMod,
  type Railjack,
  type RailjackArmament,
  type RailjackComponent,
  type Arcane,
  type Archwing,
  type ArchwingMod,
  type Companion,
  type CompanionMod,
  type CompanionPart,
  type GameDataManifest,
  type KDrive,
  type KDriveMod,
  type KDrivePart,
  type Mod,
  type Necramech,
  type NecramechMod,
  type Shard,
  type Warframe,
  type Weapon,
  type WeaponArcane,
  type WeaponMod,
  type WeaponPart,
} from "@cephalon-forge/shared";
import { currentRelease } from "./current.generated";

/**
 * Typed access to the current published release. The files were validated
 * against the shared schemas when they were built and published, and again
 * by this package's tests, so they're cast rather than re-parsed at runtime.
 */
export const manifest = currentRelease.manifest as unknown as GameDataManifest;
export const warframes = currentRelease.warframes as unknown as Warframe[];
export const abilities = currentRelease.abilities as unknown as Ability[];
export const mods = currentRelease.mods as unknown as Mod[];
export const arcanes = currentRelease.arcanes as unknown as Arcane[];
export const shards = currentRelease.shards as unknown as Shard[];
export const weapons = currentRelease.weapons as unknown as Weapon[];
export const weaponMods = currentRelease.weaponMods as unknown as WeaponMod[];
export const weaponArcanes = currentRelease.weaponArcanes as unknown as WeaponArcane[];
export const weaponParts = currentRelease.weaponParts as unknown as WeaponPart[];
export const companions = currentRelease.companions as unknown as Companion[];
export const companionMods = currentRelease.companionMods as unknown as CompanionMod[];
export const companionParts = currentRelease.companionParts as unknown as CompanionPart[];
export const archwings = currentRelease.archwings as unknown as Archwing[];
export const archwingMods = currentRelease.archwingMods as unknown as ArchwingMod[];
export const necramechs = currentRelease.necramechs as unknown as Necramech[];
export const necramechMods = currentRelease.necramechMods as unknown as NecramechMod[];
export const kdrives = currentRelease.kdrives as unknown as KDrive[];
export const kdriveParts = currentRelease.kdriveParts as unknown as KDrivePart[];
export const kdriveMods = currentRelease.kdriveMods as unknown as KDriveMod[];
export const ampParts = currentRelease.ampParts as unknown as AmpPart[];
export const operatorArcanes = currentRelease.operatorArcanes as unknown as OperatorArcane[];
export const focusSchools = currentRelease.focusSchools as unknown as FocusSchool[];
export const railjacks = currentRelease.railjacks as unknown as Railjack[];
export const railjackComponents =
  currentRelease.railjackComponents as unknown as RailjackComponent[];
export const railjackArmaments = currentRelease.railjackArmaments as unknown as RailjackArmament[];
export const plexusMods = currentRelease.plexusMods as unknown as PlexusMod[];

const warframeById = new Map(warframes.map((w) => [w.id, w]));
const abilityById = new Map(abilities.map((a) => [a.id, a]));
const weaponById = new Map(weapons.map((w) => [w.id, w]));
const companionById = new Map(companions.map((c) => [c.id, c]));
const archwingById = new Map(archwings.map((a) => [a.id, a]));
const necramechById = new Map(necramechs.map((n) => [n.id, n]));
const kdriveById = new Map(kdrives.map((k) => [k.id, k]));
const ampPartById = new Map(ampParts.map((p) => [p.id, p]));
const railjackById = new Map(railjacks.map((r) => [r.id, r]));

export function getWarframe(id: string): Warframe | undefined {
  return warframeById.get(id);
}

export function getAbility(id: string): Ability | undefined {
  return abilityById.get(id);
}

/** Other variants in the same family, e.g. Saryn ↔ Saryn Prime. */
export function getVariants(warframe: Warframe): Warframe[] {
  return warframes.filter((w) => w.familyId === warframe.familyId && w.id !== warframe.id);
}

/** Mods that name this Warframe (or its family) as their only target, e.g. augments. */
export function getSpecificMods(warframe: Warframe): Mod[] {
  return mods.filter(
    (m) =>
      m.compatibility.kind === "warframe-specific" &&
      m.compatibility.warframeIds.includes(warframe.id),
  );
}

export function getWeapon(id: string): Weapon | undefined {
  return weaponById.get(id);
}

/** Other weapons of the same family, e.g. Soma ↔ Soma Prime. */
export function getWeaponVariants(weapon: Weapon): Weapon[] {
  return weapons.filter((w) => w.familyName === weapon.familyName && w.id !== weapon.id);
}

/** Every mod that fits this weapon, stances included. */
export function getModsForWeapon(weapon: Weapon): WeaponMod[] {
  return weaponMods.filter((m) => weaponModFits(m, weapon));
}

/** Mods that only fit this weapon's family or a few named weapons, e.g. syndicate augments. */
export function getSpecificWeaponMods(weapon: Weapon): WeaponMod[] {
  return getModsForWeapon(weapon).filter(
    (m) =>
      m.compatibility.kind === "rule" &&
      m.compatibility.weaponIds !== null &&
      m.category !== "stance",
  );
}

export function getArcanesForWeapon(weapon: Weapon): WeaponArcane[] {
  return weaponArcanes.filter((a) => weaponArcaneFits(a, weapon));
}

const weaponPartById = new Map(weaponParts.map((p) => [p.id, p]));

export function getWeaponPart(id: string): WeaponPart | undefined {
  return weaponPartById.get(id);
}

/** The grips, and loaders or links, a Kitgun or Zaw can be built with (none for others). */
export function getPartsForWeapon(weapon: Weapon): WeaponPart[] {
  return weapon.modular ? weaponParts.filter((p) => weaponPartFits(p, weapon)) : [];
}

export function getCompanion(id: string): Companion | undefined {
  return companionById.get(id);
}

/** Every mod that fits this companion, precepts included. Its claws' mods are weapon mods. */
export function getModsForCompanion(companion: Companion): CompanionMod[] {
  return companionMods.filter((m) => companionModFits(m, companion));
}

/** The parts a MOA or Hound is built from (none for other companions), in catalog order. */
export function getPartsForCompanion(companion: Companion): CompanionPart[] {
  return companion.modular ? companionParts.filter((p) => p.modular === companion.modular) : [];
}

export function getArchwing(id: string): Archwing | undefined {
  return archwingById.get(id);
}

/** Every mod that fits this Archwing, augments included. */
export function getModsForArchwing(archwing: Archwing): ArchwingMod[] {
  return archwingMods.filter((m) => archwingModFits(m, archwing));
}

export function getNecramech(id: string): Necramech | undefined {
  return necramechById.get(id);
}

/** Every mod that fits this Necramech. */
export function getModsForNecramech(necramech: Necramech): NecramechMod[] {
  return necramechMods.filter((m) => archwingModFits(m, necramech));
}

export function getKDrive(id: string): KDrive | undefined {
  return kdriveById.get(id);
}

/** Every mod that fits this K-Drive (all K-Drive mods fit every K-Drive). */
export function getModsForKDrive(kdrive: KDrive): KDriveMod[] {
  return kdriveMods.filter((m) => archwingModFits(m, kdrive));
}

export function getAmpPart(id: string): AmpPart | undefined {
  return ampPartById.get(id);
}

/** The Railjack, as the item a Railjack build is for. */
export function getRailjack(id: string): Railjack | undefined {
  return railjackById.get(id);
}

/** A prism, as the item an Amp build is for. */
export function getAmpPrism(id: string): AmpPart | undefined {
  const part = ampPartById.get(id);
  return part?.part === "prism" ? part : undefined;
}
