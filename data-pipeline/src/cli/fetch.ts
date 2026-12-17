/**
 * Downloads a raw source snapshot at a pinned version tag.
 *   pnpm data:fetch --source-version v1.1276.51
 * Raw files are kept locally (gitignored); their SHA-256 goes into snapshot.json
 * and later into the release manifest, so a release can be traced and re-checked.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WFCD_SOURCE, WIKI_SOURCE, rawDirFor } from "../config";
import { sha256, writeJson } from "../release-io";
import { readArgs } from "./args";

const { "source-version": sourceVersion } = readArgs(["source-version"]);

if (!/^v\d+\.\d+\.\d+$/.test(sourceVersion)) {
  console.error(`--source-version must be a release tag like v1.1276.51, got "${sourceVersion}"`);
  process.exit(1);
}

const dir = rawDirFor(sourceVersion);
if (existsSync(join(dir, "snapshot.json"))) {
  console.error(`Snapshot ${sourceVersion} already exists at ${dir}. Raw snapshots are immutable.`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

async function download(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "cephalon-forge-data-pipeline" } });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return res.text();
}

const files = [];
for (const file of WFCD_SOURCE.files) {
  const url = WFCD_SOURCE.fileUrl(sourceVersion, file);
  const body = await download(url);
  JSON.parse(body); // fail early on non-JSON
  writeFileSync(join(dir, file), body, "utf8");
  files.push({ file, url, sha256: sha256(body), bytes: Buffer.byteLength(body) });
  console.log(`✓ ${file} (${(Buffer.byteLength(body) / 1024).toFixed(0)} KiB)`);
}

for (const { file, title, revision } of WIKI_SOURCE.modules) {
  const url = WIKI_SOURCE.fileUrl(title, revision);
  const body = await download(url);
  if (!/\breturn\b/.test(body))
    throw new Error(`${title} @${revision} doesn't look like a Lua table`);
  writeFileSync(join(dir, file), body, "utf8");
  files.push({ file, url, sha256: sha256(body), bytes: Buffer.byteLength(body) });
  console.log(`✓ ${file} (${title} @${revision})`);
}

// The source's README badge carries the game update it was built from.
const readme = await download(WFCD_SOURCE.readmeUrl(sourceVersion));
const gameVersion = readme.match(/warframe_update-([0-9.]+)-/)?.[1] ?? null;
if (!gameVersion) console.warn("! Could not read the game version from the source README");

writeJson(join(dir, "snapshot.json"), {
  dataset: WFCD_SOURCE.dataset,
  sourceVersion,
  gameVersion,
  fetchedAt: new Date().toISOString(),
  files,
});
console.log(`Snapshot saved to ${dir} (game version reported: ${gameVersion ?? "unknown"})`);
