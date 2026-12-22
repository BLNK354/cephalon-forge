import type {
  AmpCatalog,
  ArchwingCatalog,
  CompanionCatalog,
  EngineCatalog,
  KDriveCatalog,
  LoadoutCatalogs,
  NecramechCatalog,
  RailjackCatalog,
  WeaponCatalog,
} from "@cephalon-forge/build-engine";
import {
  ampParts,
  focusSchools,
  operatorArcanes,
  arcanes,
  archwingMods,
  archwings,
  companionMods,
  companionParts,
  companions,
  mods,
  necramechMods,
  necramechs,
  kdriveMods,
  kdrives,
  plexusMods,
  railjackArmaments,
  railjackComponents,
  railjacks,
  shards,
  warframes,
  weaponArcanes,
  weaponMods,
  weaponParts,
  weapons,
} from "@cephalon-forge/game-data";

/** All game data, for calculating any build. Server only: it's far too big to send. */
export const engineCatalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

/** Every weapon, weapon mod, weapon arcane and Kitgun or Zaw part. Server only, like `engineCatalog`. */
export const weaponEngineCatalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
  weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
};

/** Every companion, companion mod and MOA or Hound part. Server only, like `engineCatalog`. */
export const companionEngineCatalog: CompanionCatalog = {
  companions: new Map(companions.map((c) => [c.id, c])),
  companionMods: new Map(companionMods.map((m) => [m.id, m])),
  companionParts: new Map(companionParts.map((p) => [p.id, p])),
};

/** Every Archwing and Archwing mod. Server only, like `engineCatalog`. */
export const archwingEngineCatalog: ArchwingCatalog = {
  archwings: new Map(archwings.map((a) => [a.id, a])),
  archwingMods: new Map(archwingMods.map((m) => [m.id, m])),
};

/** Every Necramech and Necramech mod. Server only, like `engineCatalog`. */
export const necramechEngineCatalog: NecramechCatalog = {
  necramechs: new Map(necramechs.map((n) => [n.id, n])),
  necramechMods: new Map(necramechMods.map((m) => [m.id, m])),
};

/** Every K-Drive and K-Drive mod. Server only, like `engineCatalog`. */
export const kdriveEngineCatalog: KDriveCatalog = {
  kdrives: new Map(kdrives.map((k) => [k.id, k])),
  kdriveMods: new Map(kdriveMods.map((m) => [m.id, m])),
};

/** Every Amp part, Operator and Amp arcane, and Focus school. Small enough to send to browsers. */
export const ampEngineCatalog: AmpCatalog = {
  parts: new Map(ampParts.map((p) => [p.id, p])),
  arcanes: new Map(operatorArcanes.map((a) => [a.id, a])),
  schools: new Map(focusSchools.map((s) => [s.id, s])),
};

/** The Railjack, its components, armaments and Plexus mods. Small enough to send to browsers. */
export const railjackEngineCatalog: RailjackCatalog = {
  railjacks: new Map(railjacks.map((r) => [r.id, r])),
  mods: new Map(plexusMods.map((m) => [m.id, m])),
  components: new Map(railjackComponents.map((c) => [c.id, c])),
  armaments: new Map(railjackArmaments.map((a) => [a.id, a])),
};

/** Everything a loadout can hold. Server only. */
export const loadoutCatalogs: LoadoutCatalogs = {
  engine: engineCatalog,
  weapon: weaponEngineCatalog,
  companion: companionEngineCatalog,
  archwing: archwingEngineCatalog,
  necramech: necramechEngineCatalog,
};
