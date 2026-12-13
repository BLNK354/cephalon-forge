import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import type { PublishedBuild, ReportReason } from "@cephalon-forge/shared";
import { getFirebase } from "@/lib/firebase/client";
import { getDisplayName, getPublishedBuild } from "./community";

/*
 * What moderators can do. firestore.rules checks every step against
 * /moderators/{uid}, so hiding the buttons is only a convenience.
 */

const known = new Map<string, Promise<boolean>>();

/** Asked once per visit. A failed check is asked again next time. */
export function isModerator(uid: string): Promise<boolean> {
  let answer = known.get(uid);
  if (!answer) {
    answer = getDoc(doc(getFirebase().db, "moderators", uid)).then((d) => d.exists());
    answer.catch(() => known.delete(uid));
    known.set(uid, answer);
  }
  return answer;
}

export interface Report {
  id: string;
  reason: ReportReason;
  details: string;
  createdAt: number;
}

export interface ReportedBuild {
  buildId: string;
  /** Null when it's no longer shared. */
  build: PublishedBuild | null;
  authorName: string | null;
  reports: Report[];
}

const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0);

/** Builds with open reports, most reported first. Handles up to 100 reports at a time. */
export async function listReportedBuilds(): Promise<ReportedBuild[]> {
  const snap = await getDocs(
    query(collection(getFirebase().db, "reports"), where("status", "==", "open"), limit(100)),
  );
  const groups = new Map<string, Report[]>();
  for (const d of snap.docs) {
    const r = d.data();
    const group = groups.get(r.buildId) ?? [];
    group.push({
      id: d.id,
      reason: r.reason,
      details: r.details,
      createdAt: millis(r.createdAt),
    });
    groups.set(r.buildId, group);
  }
  const builds = await Promise.all(
    [...groups].map(async ([buildId, reports]) => {
      const build = await getPublishedBuild(buildId);
      const authorName = build && (await getDisplayName(build.authorId));
      return { buildId, build, authorName, reports };
    }),
  );
  return builds.sort((a, b) => b.reports.length - a.reports.length);
}

/** Writes in groups, because one batch holds a limited number. */
async function inBatches(
  refs: DocumentReference[],
  write: (batch: ReturnType<typeof writeBatch>, ref: DocumentReference) => void,
) {
  for (let i = 0; i < refs.length; i += 200) {
    const batch = writeBatch(getFirebase().db);
    refs.slice(i, i + 200).forEach((ref) => write(batch, ref));
    await batch.commit();
  }
}

export async function closeReports(buildId: string): Promise<void> {
  const snap = await getDocs(
    query(
      collection(getFirebase().db, "reports"),
      where("buildId", "==", buildId),
      where("status", "==", "open"),
    ),
  );
  await inBatches(
    snap.docs.map((d) => d.ref),
    (batch, ref) => batch.update(ref, { status: "closed" }),
  );
}

async function block(by: string, id: string, kind: Block["kind"], label: string) {
  const ref = doc(getFirebase().db, "publishBlocks", id);
  if ((await getDoc(ref)).exists()) return;
  const batch = writeBatch(getFirebase().db);
  batch.set(ref, { kind, label: label.slice(0, 80), by, createdAt: serverTimestamp() });
  await batch.commit();
}

/** Takes a build off the site for good. The author keeps their private copy. */
export async function removeBuild(by: string, buildId: string, name: string): Promise<void> {
  await block(by, buildId, "build", name);
  await deleteDoc(doc(getFirebase().db, "published", buildId));
  await closeReports(buildId);
}

/** Stops a player from sharing, and takes down everything they shared. */
export async function blockPlayer(by: string, uid: string, name: string | null): Promise<void> {
  await block(by, uid, "player", name ?? "Unknown player");
  const snap = await getDocs(
    query(collection(getFirebase().db, "published"), where("authorId", "==", uid)),
  );
  await inBatches(
    snap.docs.map((d) => d.ref),
    (batch, ref) => batch.delete(ref),
  );
  for (const d of snap.docs) await closeReports(d.id);
}

/** Takes a public name away and keeps it from being chosen again. */
export async function removeName(uid: string): Promise<void> {
  const { db } = getFirebase();
  const profile = doc(db, "profiles", uid);
  const nameKey = (await getDoc(profile)).data()?.nameKey as string | undefined;
  if (!nameKey) return;
  const batch = writeBatch(db);
  batch.delete(profile);
  batch.update(doc(db, "usernames", nameKey), { uid: "removed" });
  await batch.commit();
}

export async function setPicked(buildId: string, picked: boolean): Promise<void> {
  await updateDoc(doc(getFirebase().db, "published", buildId), {
    picked: picked ? true : deleteField(),
  });
}

export interface Block {
  id: string;
  kind: "build" | "player";
  label: string;
  createdAt: number;
}

export async function listBlocks(): Promise<Block[]> {
  const snap = await getDocs(collection(getFirebase().db, "publishBlocks"));
  return snap.docs
    .map((d) => ({
      id: d.id,
      // Blocks made in the Firebase console may be empty.
      kind: (d.data().kind ?? "build") as Block["kind"],
      label: (d.data().label ?? d.id) as string,
      createdAt: millis(d.data().createdAt),
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function removeBlock(id: string): Promise<void> {
  await deleteDoc(doc(getFirebase().db, "publishBlocks", id));
}
