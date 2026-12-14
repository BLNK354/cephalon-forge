import {
  collection,
  collectionGroup,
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
  type QueryConstraint,
} from "firebase/firestore";
import type { PublishedBuild, ReportReason } from "@cephalon-forge/shared";
import { getFirebase } from "@/lib/firebase/client";
import { deleteComment } from "./comments";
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

export interface Reported {
  buildId: string;
  /** Set when the reports are about a comment under the build, not the build. */
  commentId: string | null;
  /** The comment's text. Null when it's a build, or the comment is gone. */
  text: string | null;
  /** Null when it's no longer shared. */
  build: PublishedBuild | null;
  /** Who wrote the comment or shared the build. Null when that's gone. */
  authorId: string | null;
  authorName: string | null;
  reports: Report[];
}

const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0);

type Group = Pick<Reported, "buildId" | "commentId" | "reports">;

/** Builds and comments with open reports, most reported first. Takes 100 reports at a time. */
export async function listReported(): Promise<Reported[]> {
  const snap = await getDocs(
    query(collection(getFirebase().db, "reports"), where("status", "==", "open"), limit(100)),
  );
  const groups = new Map<string, Group>();
  for (const d of snap.docs) {
    const r = d.data();
    const commentId: string | null = r.commentId ?? null;
    const key = commentId ?? r.buildId;
    const group: Group = groups.get(key) ?? { buildId: r.buildId, commentId, reports: [] };
    group.reports.push({
      id: d.id,
      reason: r.reason,
      details: r.details,
      createdAt: millis(r.createdAt),
    });
    groups.set(key, group);
  }
  const items = await Promise.all(
    [...groups.values()].map(async (group): Promise<Reported> => {
      const { buildId, commentId } = group;
      const [build, comment] = await Promise.all([
        getPublishedBuild(buildId),
        commentId
          ? getDoc(doc(getFirebase().db, "published", buildId, "comments", commentId))
          : null,
      ]);
      const authorId: string | null =
        (commentId ? comment?.data()?.authorId : build?.authorId) ?? null;
      const authorName = authorId && (await getDisplayName(authorId));
      return { ...group, text: comment?.data()?.text ?? null, build, authorId, authorName };
    }),
  );
  return items.sort((a, b) => b.reports.length - a.reports.length);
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

async function closeWhere(
  filters: QueryConstraint[],
  matches: (commentId: string | null) => boolean = () => true,
): Promise<void> {
  const snap = await getDocs(
    query(collection(getFirebase().db, "reports"), ...filters, where("status", "==", "open")),
  );
  await inBatches(
    snap.docs.filter((d) => matches(d.data().commentId ?? null)).map((d) => d.ref),
    (batch, ref) => batch.update(ref, { status: "closed" }),
  );
}

/** Closes the reports about a build, or about one comment under it. */
export function closeReports(buildId: string, commentId: string | null): Promise<void> {
  return closeWhere([where("buildId", "==", buildId)], (id) => id === commentId);
}

export async function removeComment(buildId: string, commentId: string): Promise<void> {
  await deleteComment(buildId, commentId);
  await closeReports(buildId, commentId);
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
  // Its comments went with it.
  await closeWhere([where("buildId", "==", buildId)]);
}

/** Stops a player from sharing and commenting, and takes down everything they posted. */
export async function blockPlayer(by: string, uid: string, name: string | null): Promise<void> {
  await block(by, uid, "player", name ?? "Unknown player");
  const { db } = getFirebase();
  const [builds, comments] = await Promise.all([
    getDocs(query(collection(db, "published"), where("authorId", "==", uid))),
    getDocs(query(collectionGroup(db, "comments"), where("authorId", "==", uid))),
  ]);
  await inBatches(
    [...builds.docs, ...comments.docs].map((d) => d.ref),
    (batch, ref) => batch.delete(ref),
  );
  for (const d of builds.docs) await closeWhere([where("buildId", "==", d.id)]);
  if (comments.size > 0) {
    const gone = new Set(comments.docs.map((d) => d.id));
    await closeWhere([], (id) => id !== null && gone.has(id));
  }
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
