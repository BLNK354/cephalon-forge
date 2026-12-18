import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import {
  buildKind,
  buildItemId,
  DisplayNameSchema,
  goalsFor,
  PublishDetailsSchema,
  PublishedBuildSchema,
  REPORT_DETAILS_MAX,
  searchTerms,
  type PublishDetails,
  type BuildKind,
  type PublishedBuild,
  type ReportReason,
} from "@cephalon-forge/shared";
import { getFirebase } from "@/lib/firebase/client";
import { getMySavedBuild } from "./builds";

/*
 * Public names, published builds and reports. As with saved builds, the browser
 * writes straight to Firestore and firestore.rules decides what's allowed.
 */

/** A refusal we can explain to the player. */
export class CommunityError extends Error {}

export const WAIT = "Wait a few seconds and try again.";

export function denied(err: unknown): boolean {
  return (err as { code?: string }).code === "permission-denied";
}

export function communityErrorMessage(err: unknown): string {
  if (err instanceof CommunityError) return err.message;
  switch ((err as { code?: string }).code) {
    case "permission-denied":
      return `That wasn't allowed. ${WAIT}`;
    case "unavailable":
      return "Couldn't reach the database. Check your connection and try again.";
    case "resource-exhausted":
      return "The free usage limit for today has been reached. Try again tomorrow.";
    default:
      return "Something went wrong. Please try again.";
  }
}

// ── Public names ─────────────────────────────────────────────────────────────

/** The player's public name, or null if they haven't chosen one. */
export async function getDisplayName(uid: string): Promise<string | null> {
  const snap = await getDoc(doc(getFirebase().db, "profiles", uid));
  return (snap.data()?.displayName as string | undefined) ?? null;
}

function parseName(input: string): string {
  const parsed = DisplayNameSchema.safeParse(input);
  if (!parsed.success) throw new CommunityError(parsed.error.issues[0]!.message);
  return parsed.data;
}

/** Checks a name before sign-up and returns it as it will be stored. It isn't held yet. */
export async function checkNameFree(input: string): Promise<string> {
  const name = parseName(input);
  const holder = await getDoc(doc(getFirebase().db, "usernames", name.toLowerCase()));
  if (holder.exists()) throw new CommunityError("That name is taken.");
  return name;
}

/** Claims a name (or changes it) and returns it as stored. */
export async function setDisplayName(uid: string, input: string): Promise<string> {
  const displayName = parseName(input);
  const nameKey = displayName.toLowerCase();
  const { db } = getFirebase();
  const profile = doc(db, "profiles", uid);
  const holder = doc(db, "usernames", nameKey);

  const [current, taken] = await Promise.all([getDoc(profile), getDoc(holder)]);
  if (taken.exists() && taken.data().uid !== uid) {
    throw new CommunityError("That name is taken.");
  }
  const old = current.data();
  if (old?.displayName === displayName) return displayName;

  const batch = writeBatch(db);
  if (!taken.exists()) batch.set(holder, { uid });
  if (old && old.nameKey !== nameKey) batch.delete(doc(db, "usernames", old.nameKey as string));
  batch.set(profile, {
    displayName,
    nameKey,
    createdAt: old?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    if (!denied(err)) throw err;
    throw new CommunityError(
      old
        ? "The name couldn't be changed. You can change it once a minute."
        : "That name couldn't be used. Someone may have just taken it.",
    );
  }
  return displayName;
}

// ── Published builds ─────────────────────────────────────────────────────────

function toPublished(data: DocumentData | undefined): PublishedBuild | null {
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  const parsed = PublishedBuildSchema.safeParse({
    ...data,
    createdAt: millis(data?.createdAt),
    updatedAt: millis(data?.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}

export async function getPublishedBuild(buildId: string): Promise<PublishedBuild | null> {
  return toPublished((await getDoc(doc(getFirebase().db, "published", buildId))).data());
}

/** Visibility of each build the player has published, by build id. */
export async function listMyPublished(
  uid: string,
): Promise<Record<string, PublishedBuild["visibility"]>> {
  const snap = await getDocs(
    query(collection(getFirebase().db, "published"), where("authorId", "==", uid)),
  );
  return Object.fromEntries(
    snap.docs.map((d) => [d.id, d.data().visibility as PublishedBuild["visibility"]]),
  );
}

/** The latest public builds for a Warframe or weapon. */
export async function listSharedFor(kind: BuildKind, itemId: string): Promise<PublishedBuild[]> {
  const snap = await getDocs(
    query(
      collection(getFirebase().db, "published"),
      where("visibility", "==", "public"),
      // Builds shared before weapons have no `kind`, so Warframes are found by their id.
      where(kind === "warframe" ? "warframeId" : "itemId", "==", itemId),
      orderBy("updatedAt", "desc"),
      limit(12),
    ),
  );
  return snap.docs.flatMap((d) => toPublished(d.data()) ?? []);
}

/** Publishes the saved copy of a build, or replaces what's already published. */
export async function publishBuild(
  uid: string,
  buildId: string,
  details: PublishDetails,
  facts: { formaCount: number; itemName: string },
): Promise<void> {
  const parsed = PublishDetailsSchema.safeParse(details);
  if (!parsed.success) throw new CommunityError("Check the description and choices.");
  const { db } = getFirebase();
  const ref = doc(db, "published", buildId);
  // Read back what's saved: the rules compare the public copy with it.
  const [saved, existing] = await Promise.all([getMySavedBuild(buildId), getDoc(ref)]);
  if (!saved) throw new CommunityError("Save this build before publishing it.");
  const kind = buildKind(saved);
  if (!Object.hasOwn(goalsFor(kind), parsed.data.goal)) {
    throw new CommunityError("Choose a goal for this build.");
  }

  const batch = writeBatch(db);
  batch.set(ref, {
    id: buildId,
    authorId: uid,
    name: saved.name,
    kind,
    ...(kind === "warframe" ? { warframeId: buildItemId(saved) } : { itemId: buildItemId(saved) }),
    gameDataVersion: saved.gameDataVersion,
    schemaVersion: saved.schemaVersion,
    calculationVersion: saved.calculationVersion,
    configuration: saved.configuration,
    ...parsed.data,
    ...(saved.basedOn && { basedOn: saved.basedOn }),
    ...(saved.remix && { remix: true }),
    formaCount: facts.formaCount,
    terms: searchTerms(saved.name, facts.itemName),
    // Left out on purpose: `picked`. Moderators picked the version they saw.
    likeCount: existing.data()?.likeCount ?? 0,
    createdAt: existing.data()?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, "activity", uid), { publishedAt: serverTimestamp() }, { merge: true });
  try {
    await batch.commit();
  } catch (err) {
    if (!denied(err)) throw err;
    throw new CommunityError(`The build couldn't be published. ${WAIT}`);
  }
}

export async function unpublishBuild(buildId: string): Promise<void> {
  await deleteDoc(doc(getFirebase().db, "published", buildId));
}

// ── Likes ────────────────────────────────────────────────────────────────────

/** A like counts for one sharing of a build: unsharing and sharing again starts over. */
async function readLike(uid: string, buildId: string) {
  const { db } = getFirebase();
  const like = doc(db, "likes", `${buildId}_${uid}`);
  const shared = doc(db, "published", buildId);
  const [likeSnap, sharedSnap] = await Promise.all([getDoc(like), getDoc(shared)]);
  const sharedAt = sharedSnap.data()?.createdAt as Timestamp | undefined;
  const likedAt = likeSnap.data()?.sharedAt as Timestamp | undefined;
  const liked = sharedAt !== undefined && likedAt?.isEqual(sharedAt) === true;
  return { like, shared, sharedAt, liked };
}

export async function hasLiked(uid: string, buildId: string): Promise<boolean> {
  return (await readLike(uid, buildId)).liked;
}

/** Adds or takes back a like. The rules check that the count moves with it. */
export async function setLiked(uid: string, buildId: string, on: boolean): Promise<void> {
  const { like, shared, sharedAt, liked } = await readLike(uid, buildId);
  if (!sharedAt) throw new CommunityError("This build isn't shared any more.");
  if (liked === on) return;
  const batch = writeBatch(getFirebase().db);
  if (on) batch.set(like, { buildId, uid, sharedAt });
  else batch.delete(like);
  batch.update(shared, { likeCount: increment(on ? 1 : -1) });
  await batch.commit();
}

// ── Reports ──────────────────────────────────────────────────────────────────

/** A shared build, or one comment under it. */
export interface ReportSubject {
  buildId: string;
  commentId?: string;
}

const reportRef = (uid: string, { buildId, commentId }: ReportSubject) =>
  doc(getFirebase().db, "reports", `${commentId ?? buildId}_${uid}`);

export async function hasReported(uid: string, subject: ReportSubject): Promise<boolean> {
  return (await getDoc(reportRef(uid, subject))).exists();
}

export async function sendReport(
  uid: string,
  subject: ReportSubject,
  reason: ReportReason,
  details: string,
): Promise<void> {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(reportRef(uid, subject), {
    ...subject,
    reporterId: uid,
    reason,
    details: details.trim().slice(0, REPORT_DETAILS_MAX),
    status: "open",
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "activity", uid), { reportedAt: serverTimestamp() }, { merge: true });
  try {
    await batch.commit();
  } catch (err) {
    if (!denied(err)) throw err;
    throw new CommunityError(`The report couldn't be sent. ${WAIT}`);
  }
}
