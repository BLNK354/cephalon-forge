import type { Firestore } from "firebase-admin/firestore";
import type { WarframeStats, WeaponPlayerStats } from "@cephalon-forge/build-engine";
import { STATS_COLLECTION, weaponStatsId } from "./job";

/** When the daily count last ran, or null if it never has. */
type Counted = { countedAt: string | null };

/** What the builder gets for one Warframe. `goals` is empty until player builds count. */
export interface PlayerStatsReply extends WarframeStats, Counted {}

/** The same for one weapon. */
export interface WeaponPlayerStatsReply extends WeaponPlayerStats, Counted {}

async function readSummary(db: Firestore, docId: string) {
  const [doc, meta] = await Promise.all([
    db.collection(STATS_COLLECTION).doc(docId).get(),
    db.collection(STATS_COLLECTION).doc("_meta").get(),
  ]);
  const at = meta.data()?.updatedAt;
  return {
    goals: doc.data()?.goals ?? {},
    countedAt: at && typeof at.toDate === "function" ? (at.toDate().toISOString() as string) : null,
  };
}

export async function readPlayerStats(
  db: Firestore,
  warframeId: string,
): Promise<PlayerStatsReply> {
  const { goals, countedAt } = await readSummary(db, warframeId);
  return { warframeId, goals: goals as WarframeStats["goals"], countedAt };
}

export async function readWeaponPlayerStats(
  db: Firestore,
  weaponId: string,
): Promise<WeaponPlayerStatsReply> {
  const { goals, countedAt } = await readSummary(db, weaponStatsId(weaponId));
  return { weaponId, goals: goals as WeaponPlayerStats["goals"], countedAt };
}
