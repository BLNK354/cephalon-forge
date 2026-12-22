/**
 * Downloads game art for the current release and writes it, resized, into the web app.
 *   pnpm data:images
 * Files are named by our own ids, so the app can work out every URL itself. Items without
 * art are listed in the generated file. The art belongs to Digital Extremes: see
 * docs/DATA_SOURCES.md before changing what's used or how.
 */
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { CURRENT_POINTER, rawDirFor, RELEASES_DIR, REPO_ROOT, WFCD_SOURCE } from "../config";
import { readRelease } from "../release-io";

const OUT_DIR = join(REPO_ROOT, "apps/web/public/game");
// Downloads go here first and replace OUT_DIR only once every one has worked, so a failed run
// (a network timeout, say) leaves the art that was there.
const NEXT_DIR = `${OUT_DIR}.next`;
const GENERATED = join(REPO_ROOT, "apps/web/src/lib/gameArt.generated.ts");

interface RawItem {
  uniqueName: string;
  name?: string;
  imageName?: string;
}
interface Job {
  folder: string;
  id: string;
  imageName: string | undefined;
  /** Drawn over the image, e.g. a Tauforged shard's glow over the plain gem. */
  overlayName?: string | undefined;
  size: number;
}

const { currentVersion } = JSON.parse(readFileSync(CURRENT_POINTER, "utf8")) as {
  currentVersion: string;
};
const { catalog, manifest } = readRelease(join(RELEASES_DIR, currentVersion));
const tag = manifest.source.sourceVersion;

const readRaw = (file: string) =>
  JSON.parse(readFileSync(join(rawDirFor(tag), file), "utf8")) as RawItem[];
const imageByUniqueName = (file: string) =>
  new Map(readRaw(file).map((i) => [i.uniqueName, i.imageName]));

const frames = imageByUniqueName("Warframes.json");
const mods = imageByUniqueName("Mods.json");
const arcanes = imageByUniqueName("Arcanes.json");
const weaponImages = new Map([
  ...imageByUniqueName("Primary.json"),
  ...imageByUniqueName("Secondary.json"),
  ...imageByUniqueName("Melee.json"),
  ...imageByUniqueName("SentinelWeapons.json"),
  ...imageByUniqueName("Arch-Gun.json"),
  ...imageByUniqueName("Arch-Melee.json"),
]);
const archwingImages = imageByUniqueName("Archwing.json");
// Railjack turrets (V0.6 step 18). Ordnance comes from the wiki and has no art in the source.
const railjackImages = imageByUniqueName("Railjack.json");
const companionImages = new Map([
  ...imageByUniqueName("Sentinels.json"),
  ...imageByUniqueName("Pets.json"),
]);

// Like the builder: a variant copy (Flawed, Conclave…) only shows when no standard mod
// has its name, so only those need art.
const standardWeaponModNames = new Set(
  catalog.weaponMods.filter((m) => m.sourceVariant === "standard").map((m) => m.name),
);
const shownWeaponMods = catalog.weaponMods.filter(
  (m) => m.sourceVariant === "standard" || !standardWeaponModNames.has(m.name),
);

// Forma, Reactor and shard icons, and K-Drive parts, are in Misc.json (in the snapshot since
// V0.6 step 16).
const misc = readRaw("Misc.json");
const miscImages = imageByUniqueName("Misc.json");
const miscImage = (name: string) => misc.find((i) => i.name === name && i.imageName)?.imageName;

const jobs: Job[] = [
  ...catalog.warframes.map((w) => ({
    folder: "warframes",
    id: w.id,
    imageName: frames.get(w.source.uniqueName),
    size: 512,
  })),
  ...catalog.mods.map((m) => ({
    folder: "mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 256,
  })),
  ...catalog.arcanes.map((a) => ({
    folder: "arcanes",
    id: a.id,
    imageName: arcanes.get(a.source.uniqueName),
    size: 160,
  })),
  // A Zaw's art is its Strike's; Kitguns have none in the source.
  ...catalog.weapons.map((w) => ({
    folder: "weapons",
    id: w.id,
    imageName: weaponImages.get(w.source.uniqueName.split("#")[0]!),
    size: 320,
  })),
  ...catalog.weaponParts.map((p) => ({
    folder: "weapon-parts",
    id: p.id,
    imageName: weaponImages.get(p.source.uniqueName),
    size: 160,
  })),
  ...shownWeaponMods.map((m) => ({
    folder: "weapon-mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 192,
  })),
  ...catalog.weaponArcanes.map((a) => ({
    folder: "weapon-arcanes",
    id: a.id,
    imageName: arcanes.get(a.source.uniqueName),
    size: 160,
  })),
  ...catalog.companions.map((c) => ({
    folder: "companions",
    id: c.id,
    imageName: companionImages.get(c.source.uniqueName),
    size: 384,
  })),
  ...catalog.companionParts.map((p) => ({
    folder: "companion-parts",
    id: p.id,
    imageName: companionImages.get(p.source.uniqueName),
    size: 160,
  })),
  ...catalog.companionMods.map((m) => ({
    folder: "companion-mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 192,
  })),
  ...catalog.archwings.map((a) => ({
    folder: "archwings",
    id: a.id,
    imageName: archwingImages.get(a.source.uniqueName),
    size: 384,
  })),
  ...catalog.archwingMods.map((m) => ({
    folder: "archwing-mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 192,
  })),
  ...catalog.necramechs.map((n) => ({
    folder: "necramechs",
    id: n.id,
    imageName: frames.get(n.source.uniqueName),
    size: 384,
  })),
  ...catalog.necramechMods.map((m) => ({
    folder: "necramech-mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 192,
  })),
  ...catalog.kdrives.map((k) => ({
    folder: "kdrives",
    id: k.id,
    imageName: miscImages.get(k.source.uniqueName),
    size: 384,
  })),
  ...catalog.kdriveParts.map((p) => ({
    folder: "kdrive-parts",
    id: p.id,
    imageName: miscImages.get(p.source.uniqueName),
    size: 192,
  })),
  ...catalog.kdriveMods.map((m) => ({
    folder: "kdrive-mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 192,
  })),
  ...catalog.ampParts.map((p) => ({
    folder: "amp-parts",
    id: p.id,
    imageName: miscImages.get(p.source.uniqueName),
    size: 192,
  })),
  ...catalog.operatorArcanes.map((a) => ({
    folder: "operator-arcanes",
    id: a.id,
    imageName: arcanes.get(a.source.uniqueName),
    size: 192,
  })),
  ...catalog.railjacks.map((r) => ({
    folder: "railjacks",
    id: r.id,
    imageName: miscImages.get(r.source.uniqueName),
    size: 512,
  })),
  ...catalog.plexusMods.map((m) => ({
    folder: "plexus-mods",
    id: m.id,
    imageName: mods.get(m.source.uniqueName),
    size: 192,
  })),
  ...catalog.railjackArmaments.map((a) => ({
    folder: "railjack-armaments",
    id: a.id,
    imageName: railjackImages.get(a.source.uniqueName),
    size: 192,
  })),
  ...catalog.shards.map((s) => ({
    folder: "shards",
    id: s.id,
    // The source's Tauforged art is only the glow, without the gem.
    imageName: miscImage(s.name.replace(/^Tauforged /, "")),
    overlayName: s.tauforged ? miscImage(s.name) : undefined,
    size: 160,
  })),
  ...[
    ["forma", "Forma"],
    ["umbra-forma", "Umbra Forma"],
    ["omni-forma", "Omni Forma"],
    ["orokin-reactor", "Orokin Reactor"],
    ["orokin-catalyst", "Orokin Catalyst"],
  ].map(([id, name]) => ({ folder: "items", id: id!, imageName: miscImage(name!), size: 160 })),
];

async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok || res.status === 404) return res;
      throw new Error(`${res.status} for ${url}`);
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}

// Several items share one image, so download each only once.
const downloads = new Map<string, Promise<Buffer | null>>();
function download(imageName: string): Promise<Buffer | null> {
  let pending = downloads.get(imageName);
  if (!pending) {
    const url = `https://raw.githubusercontent.com/${WFCD_SOURCE.repo}/${tag}/data/img/${encodeURIComponent(imageName)}`;
    pending = get(url).then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null));
    downloads.set(imageName, pending);
  }
  return pending;
}

rmSync(NEXT_DIR, { recursive: true, force: true });
const missing: string[] = [];
let bytes = 0;
const queue = [...jobs];
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const source = job.imageName ? await download(job.imageName) : null;
      if (!source) {
        missing.push(`${job.folder}/${job.id}`);
        continue;
      }
      const overlay = job.overlayName ? await download(job.overlayName) : null;
      const { width, height } = await sharp(source).metadata();
      const combined = overlay
        ? await sharp(source)
            .ensureAlpha()
            .composite([
              { input: await sharp(overlay).resize(width, height).toBuffer(), blend: "screen" },
            ])
            .png()
            .toBuffer()
        : source;
      const image = await sharp(combined)
        .resize(job.size, job.size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      mkdirSync(join(NEXT_DIR, job.folder), { recursive: true });
      writeFileSync(join(NEXT_DIR, job.folder, `${job.id}.webp`), image);
      bytes += image.length;
    }
  }),
);

rmSync(OUT_DIR, { recursive: true, force: true });
renameSync(NEXT_DIR, OUT_DIR);
missing.sort();
writeFileSync(
  GENERATED,
  `// Generated by \`pnpm data:images\`. Do not edit by hand.
/** Data release the art was downloaded for. */
export const ART_RELEASE = "${currentVersion}";

/** Items with no art, as "folder/id". */
export const MISSING_ART: readonly string[] = ${JSON.stringify(missing)};
`,
  "utf8",
);
console.log(
  `Wrote ${jobs.length - missing.length} images (${(bytes / 1e6).toFixed(1)} MB) for ${currentVersion}.`,
);
console.log(missing.length ? `No art for: ${missing.join(", ")}` : "Every item has art.");
