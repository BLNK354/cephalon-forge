import { z } from "zod";
import { checkCatalog, type Catalog } from "./checks";
import type { IssueLog } from "./issues";
import { ARCHON_SHARDS } from "./authored/shards";
import { normalizeArcanes, normalizeWeaponArcanes } from "./normalize/arcanes";
import { NECRAMECH_MODS, normalizeArchwingMods, normalizeArchwings } from "./normalize/archwings";
import {
  normalizeCompanionMods,
  normalizeCompanionParts,
  normalizeCompanions,
} from "./normalize/companions";
import { normalizeModularWeapons } from "./normalize/modular-weapons";
import { normalizeMods } from "./normalize/mods";
import { KDRIVE_MODS, normalizeKDrives } from "./normalize/kdrives";
import { normalizeNecramechs } from "./normalize/necramechs";
import {
  normalizeAmpParts,
  normalizeFocusSchools,
  normalizeOperatorArcanes,
} from "./normalize/operator";
import {
  normalizePlexusMods,
  normalizeRailjackArmaments,
  railjackItems,
} from "./normalize/railjack";
import { railjackComponents } from "./authored/railjack";
import { normalizeWarframes } from "./normalize/warframes";
import { normalizeWeaponMods } from "./normalize/weapon-mods";
import { normalizeWeapons } from "./normalize/weapons";
import { EMPTY_WIKI, readWiki } from "./normalize/wiki";
import {
  RawArcaneSchema,
  RawArchwingSchema,
  RawMiscItemSchema,
  RawCompanionSchema,
  RawModSchema,
  RawWarframeSchema,
  RawWeaponSchema,
} from "./raw-schemas";

export interface RawSources {
  warframes: unknown;
  mods: unknown;
  arcanes: unknown;
  /** Primary.json, Secondary.json, Melee.json and SentinelWeapons.json records together. */
  weapons?: unknown;
  /** Sentinels.json and Pets.json records together. */
  companions?: unknown;
  /** Archwing.json. Arch-guns and arch-melee come with the weapons. */
  archwings?: unknown;
  /** Misc.json, for its K-Drive and Amp parts. */
  misc?: unknown;
  /** Railjack.json: the turrets. */
  railjack?: unknown;
  /** The wiki's Lua tables, as text. */
  wiki?: {
    weapons: string[];
    mods: string | null;
    companions?: string | null;
    /** Module:Weapons/data/railjack: ordnance and the Tunguska Cannon. */
    railjack?: string | null;
  };
  /** The wiki's dataset name, for records written from it. */
  wikiDataset?: string;
  /**
   * Add the hand-written Kitguns and Zaws (authored/modular-weapons.ts). On unless false:
   * synthetic fixtures turn it off, since their made-up weapons have no Zaw parts to match.
   */
  modularWeapons?: boolean;
}

/** Raw source JSON → normalized, checked catalog. Pure: no file access. */
export function buildCatalog(
  raw: RawSources,
  dataset: string,
  log: IssueLog,
): { catalog: Catalog; excluded: { name: string; reason: string }[] } {
  const rawWarframes = z.array(RawWarframeSchema).parse(raw.warframes);
  const rawMods = z.array(RawModSchema).parse(raw.mods);
  const rawArcanes = z.array(RawArcaneSchema).parse(raw.arcanes);
  const rawWeapons = z.array(RawWeaponSchema).parse(raw.weapons ?? []);
  const rawCompanions = z.array(RawCompanionSchema).parse(raw.companions ?? []);
  const rawArchwings = z.array(RawArchwingSchema).parse(raw.archwings ?? []);
  const rawMisc = z.array(RawMiscItemSchema).parse(raw.misc ?? []);
  const rawRailjack = z.array(RawWeaponSchema).parse(raw.railjack ?? []);
  const wikiDataset = raw.wikiDataset ?? "warframe-wiki";
  // Synthetic fixtures have no Railjack at all.
  const hasRailjack = rawRailjack.length > 0;
  const wiki = raw.wiki ? readWiki(raw.wiki, log) : EMPTY_WIKI;

  const { warframes, abilities, excluded } = normalizeWarframes(rawWarframes, dataset, log);
  const mods = normalizeMods(rawMods, warframes, dataset, log);
  const arcanes = normalizeArcanes(rawArcanes, dataset, log);
  const weapons = normalizeWeapons(rawWeapons, wiki, dataset, log);
  const modular =
    raw.modularWeapons === false
      ? { weapons: [], parts: [] }
      : normalizeModularWeapons(rawWeapons, weapons.weapons, dataset, log);
  const allWeapons = [...weapons.weapons, ...modular.weapons];
  const weaponMods = normalizeWeaponMods(rawMods, allWeapons, wiki, dataset, log);
  const weaponArcanes = normalizeWeaponArcanes(rawArcanes, dataset, log);
  const companions = normalizeCompanions(rawCompanions, weapons.weapons, wiki, dataset, log);
  const companionMods = normalizeCompanionMods(rawMods, companions.companions, wiki, dataset, log);
  const companionParts = normalizeCompanionParts(rawCompanions, companionMods.mods, dataset, log);
  const archwings = normalizeArchwings(rawArchwings, dataset, log);
  const archwingMods = normalizeArchwingMods(rawMods, archwings, dataset, log);
  const necramechs = normalizeNecramechs(rawWarframes, dataset, log);
  const necramechMods = normalizeArchwingMods(rawMods, necramechs, dataset, log, NECRAMECH_MODS);
  const kdrives = normalizeKDrives(rawMisc, dataset, log);
  const kdriveMods = normalizeArchwingMods(rawMods, kdrives.kdrives, dataset, log, KDRIVE_MODS);

  const byId = <T extends { id: string }>(list: T[]) =>
    [...list].sort((a, b) => a.id.localeCompare(b.id));
  const catalog: Catalog = {
    warframes: [...warframes].sort((a, b) => a.name.localeCompare(b.name)),
    abilities: byId(abilities),
    mods: byId(mods),
    arcanes: byId(arcanes.arcanes),
    shards: ARCHON_SHARDS,
    weapons: [...allWeapons].sort((a, b) => a.name.localeCompare(b.name)),
    weaponMods: byId(weaponMods),
    weaponArcanes: byId(weaponArcanes.arcanes),
    weaponParts: byId(modular.parts),
    companions: [...companions.companions].sort((a, b) => a.name.localeCompare(b.name)),
    companionMods: byId(companionMods.mods),
    companionParts: byId(companionParts),
    archwings: [...archwings].sort((a, b) => a.name.localeCompare(b.name)),
    archwingMods: byId(archwingMods),
    necramechs: [...necramechs].sort((a, b) => a.name.localeCompare(b.name)),
    necramechMods: byId(necramechMods),
    kdrives: kdrives.kdrives,
    kdriveParts: byId(kdrives.parts),
    kdriveMods: byId(kdriveMods),
    ampParts: normalizeAmpParts(rawMisc, dataset, log),
    operatorArcanes: normalizeOperatorArcanes(rawArcanes, dataset, log),
    focusSchools: normalizeFocusSchools(rawMods, dataset, log),
    railjacks: hasRailjack ? railjackItems(wikiDataset) : [],
    railjackComponents: hasRailjack ? railjackComponents(wikiDataset) : [],
    railjackArmaments: hasRailjack
      ? normalizeRailjackArmaments(
          rawRailjack,
          raw.wiki?.railjack ?? null,
          dataset,
          wikiDataset,
          log,
        )
      : [],
    plexusMods: hasRailjack ? normalizePlexusMods(rawMods, dataset, log) : [],
  };
  checkCatalog(catalog, log);
  return {
    catalog,
    excluded: [
      ...excluded,
      ...arcanes.excluded,
      ...weapons.excluded,
      ...weaponArcanes.excluded,
      ...companions.excluded,
      ...companionMods.excluded,
    ],
  };
}
