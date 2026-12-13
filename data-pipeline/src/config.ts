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
  files: ["Warframes.json", "Mods.json", "Arcanes.json"] as const,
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

export type SourceFile = (typeof WFCD_SOURCE.files)[number];

export function rawDirFor(sourceVersion: string): string {
  return join(RAW_DIR, WFCD_SOURCE.dataset, sourceVersion);
}
