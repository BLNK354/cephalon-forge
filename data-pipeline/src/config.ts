import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(here, "../..");
export const GAME_DATA_DIR = join(REPO_ROOT, "packages/game-data");

export const RAW_DIR = join(GAME_DATA_DIR, "raw");
export const STAGING_DIR = join(GAME_DATA_DIR, "staging");
export const RELEASES_DIR = join(GAME_DATA_DIR, "releases");
export const CURRENT_POINTER = join(GAME_DATA_DIR, "current.json");
export const GENERATED_INDEX = join(GAME_DATA_DIR, "src/current.generated.ts");

/**
 * The only catalog source for now: WFCD warframe-items.
 * Reviewed 2026-11-26: MIT licence, actively maintained, built from DE's public
 * export data. Values are DE's game data; WFCD provides the collection.
 */
export const WFCD_SOURCE = {
  dataset: "wfcd-warframe-items",
  repo: "WFCD/warframe-items",
  license: "MIT (WFCD/warframe-items). Game data © Digital Extremes Ltd.",
  attribution:
    "Catalog data from WFCD/warframe-items (https://github.com/WFCD/warframe-items), MIT licence, compiled from Digital Extremes' public data exports.",
  files: [
    "Warframes.json",
    "Mods.json",
    "Arcanes.json",
    "Primary.json",
    "Secondary.json",
    "Melee.json",
    "Sentinels.json",
    "Pets.json",
    "SentinelWeapons.json",
    "Archwing.json",
    "Arch-Gun.json",
    "Arch-Melee.json",
    // K-Drive parts (type "K-Drive Component"; V0.6 step 16).
    "Misc.json",
    // Railjack turrets (V0.6 step 18).
    "Railjack.json",
  ] as const,
  fileUrl: (version: string, file: string) =>
    `https://raw.githubusercontent.com/WFCD/warframe-items/${version}/data/json/${file}`,
  readmeUrl: (version: string) =>
    `https://raw.githubusercontent.com/WFCD/warframe-items/${version}/README.md`,
};

/**
 * Archon Shards aren't in warframe-items. Our list is authored in
 * src/authored/shards.ts from these two sources, checked against each other.
 */
export const SHARD_ATTRIBUTION =
  "Archon Shard values authored from the Warframe Wiki (https://wiki.warframe.com/w/Archon_Shard), cross-checked with WFCD/warframe-worldstate-data v3.21.2 (MIT).";

/**
 * The Warframe Wiki's weapon and mod data tables (Lua modules), pinned to a
 * revision so a release can be rebuilt exactly. We take only facts from them:
 * each weapon's class and compatibility tags, and each mod's compatibility
 * tags, matched by DE's internal name. Read 2026-12-17. Companions (types and
 * mod tags) and companion weapons (classes, and beast claws, which the source
 * doesn't list) added 2026-12-18. Arch-guns and arch-melee (classes, and arch-guns' stats as
 * heavy weapons, which the source doesn't have) added 2026-12-21. Railjack ordnance and the
 * Tunguska Cannon added 2026-12-22.
 */
export const WIKI_SOURCE = {
  dataset: "warframe-wiki",
  license: "CC BY-NC-SA 3.0 (Warframe Wiki). Game data © Digital Extremes Ltd.",
  attribution:
    "Weapon classes, companion types, beast claws, arch-gun heavy weapon stats, Railjack ordnance and compatibility tags from the Warframe Wiki (https://wiki.warframe.com), CC BY-NC-SA 3.0.",
  modules: [
    { file: "wiki-weapons-primary.lua", title: "Module:Weapons/data/primary", revision: 2830076 },
    {
      file: "wiki-weapons-secondary.lua",
      title: "Module:Weapons/data/secondary",
      revision: 2830876,
    },
    { file: "wiki-weapons-melee.lua", title: "Module:Weapons/data/melee", revision: 2832340 },
    { file: "wiki-mods.lua", title: "Module:Mods/data", revision: 2830235 },
    {
      file: "wiki-weapons-companion.lua",
      title: "Module:Weapons/data/companion",
      revision: 2830824,
    },
    { file: "wiki-companions.lua", title: "Module:Companions/data", revision: 2830662 },
    {
      file: "wiki-weapons-archwing.lua",
      title: "Module:Weapons/data/archwing",
      revision: 2822807,
    },
    // Railjack ordnance and the Tunguska Cannon, which the source lacks (V0.6 step 18).
    { file: "wiki-railjack.lua", title: "Module:Weapons/data/railjack", revision: 2817340 },
  ] as const,
  fileUrl: (title: string, revision: number) =>
    `https://wiki.warframe.com/index.php?title=${encodeURIComponent(title)}&oldid=${revision}&action=raw`,
};

export type SourceFile = (typeof WFCD_SOURCE.files)[number];

export function rawDirFor(sourceVersion: string): string {
  return join(RAW_DIR, WFCD_SOURCE.dataset, sourceVersion);
}
