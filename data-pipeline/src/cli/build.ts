/**
 * Builds a staging release from a raw snapshot.
 *   pnpm data:build --source-version v1.1276.51 --release v1
 * Writes packages/game-data/staging/<release>/ with the catalog files,
 * manifest.json and report.md. Nothing is published until data:publish.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { SCHEMA_VERSION } from "@cephalon-forge/shared";
import { buildCatalog } from "../build-catalog";
import {
  RELEASES_DIR,
  SHARD_ATTRIBUTION,
  STAGING_DIR,
  WFCD_SOURCE,
  WIKI_SOURCE,
  rawDirFor,
} from "../config";
import { diffCatalogs } from "../diff";
import { IssueLog } from "../issues";
import {
  CATALOG_FILES,
  listReleases,
  readJson,
  readRelease,
  sha256,
  writeRelease,
} from "../release-io";
import { renderReport } from "../report";
import { readArgs } from "./args";

const { "source-version": sourceVersion, release } = readArgs(["source-version", "release"]);

if (!/^v\d+$/.test(release)) {
  console.error(`--release must look like v1, v2…, got "${release}"`);
  process.exit(1);
}
if (existsSync(join(RELEASES_DIR, release))) {
  console.error(`Release ${release} is already published. Published releases are immutable.`);
  process.exit(1);
}

const rawDir = rawDirFor(sourceVersion);
const snapshot = z
  .object({
    dataset: z.string(),
    sourceVersion: z.string(),
    gameVersion: z.string().nullable(),
    files: z.array(z.object({ file: z.string(), url: z.url(), sha256: z.string() })),
  })
  .parse(readJson(join(rawDir, "snapshot.json")));

// Refuse to build from raw files that changed since they were fetched.
const rawFiles: Record<string, unknown> = {};
for (const f of snapshot.files) {
  const body = readFileSync(join(rawDir, f.file));
  if (sha256(body) !== f.sha256) {
    console.error(`${f.file} no longer matches its snapshot hash. Re-fetch the snapshot.`);
    process.exit(1);
  }
  const text = body.toString("utf8");
  rawFiles[f.file] = f.file.endsWith(".lua") ? text : JSON.parse(text);
}

const log = new IssueLog();
const { catalog, excluded } = buildCatalog(
  {
    warframes: rawFiles["Warframes.json"],
    mods: rawFiles["Mods.json"],
    arcanes: rawFiles["Arcanes.json"],
    weapons: [
      ...((rawFiles["Primary.json"] as unknown[] | undefined) ?? []),
      ...((rawFiles["Secondary.json"] as unknown[] | undefined) ?? []),
      ...((rawFiles["Melee.json"] as unknown[] | undefined) ?? []),
      ...((rawFiles["SentinelWeapons.json"] as unknown[] | undefined) ?? []),
      ...((rawFiles["Arch-Gun.json"] as unknown[] | undefined) ?? []),
      ...((rawFiles["Arch-Melee.json"] as unknown[] | undefined) ?? []),
    ],
    companions: [
      ...((rawFiles["Sentinels.json"] as unknown[] | undefined) ?? []),
      ...((rawFiles["Pets.json"] as unknown[] | undefined) ?? []),
    ],
    archwings: (rawFiles["Archwing.json"] as unknown[] | undefined) ?? [],
    misc: (rawFiles["Misc.json"] as unknown[] | undefined) ?? [],
    railjack: (rawFiles["Railjack.json"] as unknown[] | undefined) ?? [],
    wikiDataset: WIKI_SOURCE.dataset,
    wiki: {
      weapons: WIKI_SOURCE.modules
        .filter((m) => m.file.startsWith("wiki-weapons-"))
        .map((m) => rawFiles[m.file])
        .filter((text): text is string => typeof text === "string"),
      mods: (rawFiles["wiki-mods.lua"] as string | undefined) ?? null,
      companions: (rawFiles["wiki-companions.lua"] as string | undefined) ?? null,
      railjack: (rawFiles["wiki-railjack.lua"] as string | undefined) ?? null,
    },
  },
  WFCD_SOURCE.dataset,
  log,
);

const previous = listReleases()[0];
const diff = diffCatalogs(
  previous
    ? {
        version: previous.version,
        catalog: readRelease(join(RELEASES_DIR, previous.version)).catalog,
      }
    : null,
  catalog,
  log,
);

if (!snapshot.gameVersion) log.warn("GAME_VERSION_UNKNOWN", "Source did not report a game version");

const manifest = {
  version: release,
  schemaVersion: SCHEMA_VERSION,
  gameVersion: snapshot.gameVersion ?? "unknown",
  publishedAt: new Date().toISOString(),
  source: {
    dataset: WFCD_SOURCE.dataset,
    sourceVersion,
    license: `${WFCD_SOURCE.license} Weapon classes, companion types, beast claws, heavy weapon stats, Railjack ordnance and tags: ${WIKI_SOURCE.license}`,
    attribution: `${WFCD_SOURCE.attribution} ${SHARD_ATTRIBUTION} ${WIKI_SOURCE.attribution}`,
  },
  files: { ...CATALOG_FILES },
  counts: Object.fromEntries(Object.entries(catalog).map(([k, v]) => [k, v.length])),
  rawSnapshot: snapshot.files.map(({ file, url, sha256 }) => ({ file, url, sha256 })),
};

const outDir = join(STAGING_DIR, release);
rmSync(outDir, { recursive: true, force: true });
writeRelease(outDir, manifest, catalog);
writeFileSync(
  join(outDir, "report.md"),
  renderReport({ manifest, catalog, excluded, issues: log.items, diff }),
  "utf8",
);

const errors = log.errors;
console.log(
  `Staged ${release}: ${Object.entries(catalog)
    .map(([key, list]) => `${list.length} ${key}`)
    .join(", ")}`,
);
console.log(`Report: ${join(outDir, "report.md")}`);
if (errors.length) {
  console.error(`\n${errors.length} error(s), release cannot be published:`);
  for (const e of errors.slice(0, 20)) console.error(`  ${e.code}: ${e.message}`);
  process.exit(1);
}
console.log(
  `${log.items.filter((i) => i.severity === "warning").length} warning(s); review the report before publishing.`,
);
