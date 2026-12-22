import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GameDataManifestSchema, type GameDataManifest } from "@cephalon-forge/shared";
import type { Catalog } from "./checks";
import { RELEASES_DIR } from "./config";

export const CATALOG_FILES = {
  warframes: "warframes.json",
  abilities: "abilities.json",
  mods: "mods.json",
  arcanes: "arcanes.json",
  shards: "shards.json",
  weapons: "weapons.json",
  weaponMods: "weapon-mods.json",
  weaponArcanes: "weapon-arcanes.json",
  weaponParts: "weapon-parts.json",
  companions: "companions.json",
  companionMods: "companion-mods.json",
  companionParts: "companion-parts.json",
  archwings: "archwings.json",
  archwingMods: "archwing-mods.json",
  necramechs: "necramechs.json",
  necramechMods: "necramech-mods.json",
  kdrives: "kdrives.json",
  kdriveParts: "kdrive-parts.json",
  kdriveMods: "kdrive-mods.json",
  ampParts: "amp-parts.json",
  operatorArcanes: "operator-arcanes.json",
  focusSchools: "focus-schools.json",
  railjacks: "railjacks.json",
  railjackComponents: "railjack-components.json",
  railjackArmaments: "railjack-armaments.json",
  plexusMods: "plexus-mods.json",
} as const satisfies Record<keyof Catalog, string>;

export function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function readJson<T = unknown>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

/** Stable, diff-friendly JSON: two-space indent, trailing newline. */
export function writeJson(path: string, data: unknown): void {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export function writeRelease(dir: string, manifest: GameDataManifest, catalog: Catalog): void {
  mkdirSync(dir, { recursive: true });
  for (const [key, file] of Object.entries(CATALOG_FILES)) {
    writeJson(join(dir, file), catalog[key as keyof Catalog]);
  }
  writeJson(join(dir, "manifest.json"), GameDataManifestSchema.parse(manifest));
}

/** Reads a release. Files added to the catalog after it was published come back empty. */
export function readRelease(dir: string): { manifest: GameDataManifest; catalog: Catalog } {
  const manifest = GameDataManifestSchema.parse(readJson(join(dir, "manifest.json")));
  const catalog = Object.fromEntries(
    Object.entries(CATALOG_FILES).map(([key, file]) => [
      key,
      key in manifest.files ? readJson(join(dir, file)) : [],
    ]),
  ) as unknown as Catalog;
  return { manifest, catalog };
}

/** Published releases, newest first by publish time. */
export function listReleases(): { version: string; publishedAt: string }[] {
  if (!existsSync(RELEASES_DIR)) return [];
  return readdirSync(RELEASES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(RELEASES_DIR, d.name, "manifest.json")))
    .map((d) => {
      const m = GameDataManifestSchema.parse(readJson(join(RELEASES_DIR, d.name, "manifest.json")));
      return { version: m.version, publishedAt: m.publishedAt };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
