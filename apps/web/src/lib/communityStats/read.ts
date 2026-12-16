import type { Firestore } from "firebase-admin/firestore";
import type { WarframeStats } from "@cephalon-forge/build-engine";
import { STATS_COLLECTION } from "./job";

/** What the builder gets for one Warframe. `goals` is empty until player builds count. */
export interface PlayerStatsReply extends WarframeStats {
  /** When the daily count last ran, or null if it never has. */
  countedAt: string | null;
}

export async function readPlayerStats(
  db: Firestore,
  warframeId: string,
): Promise<PlayerStatsReply> {
  const [doc, meta] = await Promise.all([
    db.collection(STATS_COLLECTION).doc(warframeId).get(),
    db.collection(STATS_COLLECTION).doc("_meta").get(),
  ]);
  const goals = (doc.data()?.goals ?? {}) as WarframeStats["goals"];
  const at = meta.data()?.updatedAt;
  return {
    warframeId,
    goals,
    countedAt: at && typeof at.toDate === "function" ? at.toDate().toISOString() : null,
  };
}
