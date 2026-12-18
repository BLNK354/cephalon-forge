import type { Firestore, WriteBatch } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import {
  countPlayerBuilds,
  countPlayerWeaponBuilds,
  type CountableBuild,
  type CountableWeaponBuild,
} from "@cephalon-forge/build-engine";
import { manifest } from "@cephalon-forge/game-data";
import {
  BUILD_GOALS,
  BuildConfigurationSchema,
  WEAPON_GOALS,
  type BuildGoal,
  type WeaponBuildGoal,
} from "@cephalon-forge/shared";
import { engineCatalog, weaponEngineCatalog } from "@/lib/engineCatalog";

/*
 * The daily count of what liked player builds use (docs/plans/community-learning.md).
 * Reads every public published build once, skips authors blocked from publishing, and
 * writes one summary per Warframe to `communityStats/{warframeId}`, one per weapon to
 * `communityStats/weapon_{weaponId}`, plus `_meta`. The collection is server only:
 * firestore.rules has no rule for it, so browsers can't read it.
 *
 * It also gives builds shared before weapon builds existed their `kind`, so the Community
 * page's equipment filter finds them. Every newer build is shared with one.
 */

export const STATS_COLLECTION = "communityStats";
const META = "_meta";
const BATCH = 400;

/** Where a weapon's summary is kept, apart from the Warframes'. */
export const weaponStatsId = (weaponId: string) => `weapon_${weaponId}`;

const FIELDS = [
  "kind",
  "warframeId",
  "itemId",
  "goal",
  "authorId",
  "likeCount",
  "picked",
  "gameDataVersion",
  "configuration",
] as const;

/** A published document as a countable build, or null if it's malformed. */
export function toCountable(data: Record<string, unknown>): CountableBuild | null {
  const { warframeId, goal, authorId, likeCount, picked, gameDataVersion } = data;
  if (
    typeof warframeId !== "string" ||
    typeof authorId !== "string" ||
    typeof gameDataVersion !== "string" ||
    typeof goal !== "string" ||
    !(goal in BUILD_GOALS) ||
    typeof likeCount !== "number" ||
    !Number.isInteger(likeCount) ||
    likeCount < 0
  ) {
    return null;
  }
  const configuration = BuildConfigurationSchema.safeParse(data.configuration);
  if (!configuration.success) return null;
  return {
    warframeId,
    goal: goal as BuildGoal,
    authorId,
    likeCount,
    picked: picked === true,
    gameDataVersion,
    configuration: configuration.data,
  };
}

/** A published weapon build as a countable one, or null if it's malformed. */
export function toCountableWeapon(data: Record<string, unknown>): CountableWeaponBuild | null {
  const { itemId, goal, authorId, likeCount, picked, gameDataVersion } = data;
  if (
    typeof itemId !== "string" ||
    typeof authorId !== "string" ||
    typeof gameDataVersion !== "string" ||
    typeof goal !== "string" ||
    !(goal in WEAPON_GOALS) ||
    typeof likeCount !== "number" ||
    !Number.isInteger(likeCount) ||
    likeCount < 0
  ) {
    return null;
  }
  const configuration = BuildConfigurationSchema.safeParse(data.configuration);
  if (!configuration.success) return null;
  return {
    weaponId: itemId,
    goal: goal as WeaponBuildGoal,
    authorId,
    likeCount,
    picked: picked === true,
    gameDataVersion,
    configuration: configuration.data,
  };
}

export interface JobReport {
  /** Public builds read. */
  read: number;
  /** Of those, the ones that could be counted (well-formed, author not blocked). */
  usable: number;
  /** Warframes with a summary. */
  warframes: number;
  /** Weapons with a summary. */
  weapons: number;
  /** Warframe or weapon and goal pairs with enough data to use. */
  ready: number;
  /** Builds shared before weapons that were given `kind: "warframe"`. */
  kindsAdded: number;
}

export async function runCommunityStats(db: Firestore): Promise<JobReport> {
  const [published, blocks, existing] = await Promise.all([
    db
      .collection("published")
      .where("visibility", "==", "public")
      .select(...FIELDS)
      .get(),
    db.collection("publishBlocks").select().get(),
    db.collection(STATS_COLLECTION).select().get(),
  ]);
  const blocked = new Set(blocks.docs.map((d) => d.id));

  const writes: ((batch: WriteBatch) => void)[] = [];
  const builds: CountableBuild[] = [];
  const weaponBuilds: CountableWeaponBuild[] = [];
  let kindsAdded = 0;
  for (const doc of published.docs) {
    const data = doc.data();
    if (data.kind === undefined && typeof data.warframeId === "string") {
      // Only `kind` changes, so the author's own later updates still match their saved build.
      writes.push((b) => b.update(doc.ref, { kind: "warframe" }));
      kindsAdded++;
    }
    const isWeapon = typeof data.itemId === "string";
    const build = isWeapon ? toCountableWeapon(data) : toCountable(data);
    if (!build || blocked.has(build.authorId)) continue;
    if ("weaponId" in build) weaponBuilds.push(build);
    else builds.push(build);
  }

  const stats = countPlayerBuilds(builds, engineCatalog, manifest.version);
  const weaponStats = countPlayerWeaponBuilds(
    weaponBuilds,
    weaponEngineCatalog,
    manifest.version,
  );
  const col = db.collection(STATS_COLLECTION);
  const summaries = [
    ...stats.map((s) => ({ id: s.warframeId, data: s })),
    ...weaponStats.map((s) => ({ id: weaponStatsId(s.weaponId), data: s })),
  ];
  const keep = new Set(summaries.map((s) => s.id));
  for (const s of summaries) {
    writes.push((b) =>
      b.set(col.doc(s.id), {
        ...s.data,
        gameDataVersion: manifest.version,
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  }
  // Warframes and weapons no longer counted (their builds were removed or lost likes).
  for (const doc of existing.docs) {
    if (doc.id !== META && !keep.has(doc.id)) writes.push((b) => b.delete(doc.ref));
  }
  const ready = [...stats, ...weaponStats].reduce(
    (n, s) => n + Object.values(s.goals).filter((g) => g?.ready).length,
    0,
  );
  const report: JobReport = {
    read: published.size,
    usable: builds.length + weaponBuilds.length,
    warframes: stats.length,
    weapons: weaponStats.length,
    ready,
    kindsAdded,
  };
  writes.push((b) =>
    b.set(col.doc(META), {
      ...report,
      gameDataVersion: manifest.version,
      updatedAt: FieldValue.serverTimestamp(),
    }),
  );

  for (let i = 0; i < writes.length; i += BATCH) {
    const batch = db.batch();
    writes.slice(i, i + BATCH).forEach((w) => w(batch));
    await batch.commit();
  }
  return report;
}
