import type { Firestore, WriteBatch } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { countPlayerBuilds, type CountableBuild } from "@cephalon-forge/build-engine";
import { manifest } from "@cephalon-forge/game-data";
import { BUILD_GOALS, BuildConfigurationSchema, type BuildGoal } from "@cephalon-forge/shared";
import { engineCatalog } from "@/lib/engineCatalog";

/*
 * The daily count of what liked player builds use (docs/plans/community-learning.md).
 * Reads every public published build once, skips authors blocked from publishing, and
 * writes one summary per Warframe to `communityStats/{warframeId}`, plus `_meta`. The
 * collection is server only: firestore.rules has no rule for it, so browsers can't read it.
 */

export const STATS_COLLECTION = "communityStats";
const META = "_meta";
const BATCH = 400;

const FIELDS = [
  "warframeId",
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

export interface JobReport {
  /** Public builds read. */
  read: number;
  /** Of those, the ones that could be counted (well-formed, author not blocked). */
  usable: number;
  /** Warframes with a summary. */
  warframes: number;
  /** Warframe and goal pairs with enough data to use. */
  ready: number;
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

  const builds: CountableBuild[] = [];
  for (const doc of published.docs) {
    const build = toCountable(doc.data());
    if (build && !blocked.has(build.authorId)) builds.push(build);
  }

  const stats = countPlayerBuilds(builds, engineCatalog, manifest.version);
  const keep = new Set(stats.map((s) => s.warframeId));
  const writes: ((batch: WriteBatch) => void)[] = [];
  const col = db.collection(STATS_COLLECTION);
  for (const s of stats) {
    writes.push((b) =>
      b.set(col.doc(s.warframeId), {
        ...s,
        gameDataVersion: manifest.version,
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  }
  // Warframes no longer counted (their builds were removed or lost likes).
  for (const doc of existing.docs) {
    if (doc.id !== META && !keep.has(doc.id)) writes.push((b) => b.delete(doc.ref));
  }
  const ready = stats.reduce(
    (n, s) => n + Object.values(s.goals).filter((g) => g?.ready).length,
    0,
  );
  const report: JobReport = {
    read: published.size,
    usable: builds.length,
    warframes: stats.length,
    ready,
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
