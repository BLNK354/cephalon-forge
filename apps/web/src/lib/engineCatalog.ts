import type { CompanionCatalog, EngineCatalog, WeaponCatalog } from "@cephalon-forge/build-engine";
import {
  arcanes,
  companionMods,
  companionParts,
  companions,
  mods,
  shards,
  warframes,
  weaponArcanes,
  weaponMods,
  weapons,
} from "@cephalon-forge/game-data";

/** All game data, for calculating any build. Server only: it's far too big to send. */
export const engineCatalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

/** Every weapon, weapon mod and weapon arcane. Server only, like `engineCatalog`. */
export const weaponEngineCatalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
};

/** Every companion, companion mod and MOA or Hound part. Server only, like `engineCatalog`. */
export const companionEngineCatalog: CompanionCatalog = {
  companions: new Map(companions.map((c) => [c.id, c])),
  companionMods: new Map(companionMods.map((m) => [m.id, m])),
  companionParts: new Map(companionParts.map((p) => [p.id, p])),
};
