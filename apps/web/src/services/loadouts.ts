import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import {
  buildItemId,
  buildKind,
  LOADOUT_MAIN_SLOTS,
  LOADOUT_MORE_SLOTS,
  LOADOUT_SLOT_LABELS,
  LOADOUT_SLOTS,
  LoadoutSchema,
  SaveLoadoutRequestSchema,
  type Loadout,
  type LoadoutSlot,
  type PublishedLoadoutPiece,
  type SavedBuild,
  type SaveLoadoutRequest,
} from "@cephalon-forge/shared";
import { getFirebase } from "@/lib/firebase/client";
import { CommunityError, denied, WAIT } from "./community";
import { getMySavedBuild, SaveRejected } from "./builds";

/*
 * Loadouts, straight to Firestore like saved builds. firestore.rules keeps them private
 * and checks their shape; sharing one copies each of its builds, and the rules check that
 * each copy matches the saved build.
 */

const LOADOUTS = "loadouts";
const SHARED = "publishedLoadouts";
/** The heavy weapon and Archwing pieces of a shared loadout: `${SHARED}/{id}/more/pieces`. */
const morePieces = (loadoutId: string) =>
  doc(getFirebase().db, SHARED, loadoutId, "more", "pieces");

function toLoadout(data: DocumentData | undefined): Loadout | null {
  if (!data) return null;
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  const parsed = LoadoutSchema.safeParse({
    ...data,
    createdAt: millis(data.createdAt),
    updatedAt: millis(data.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}

function checked(request: SaveLoadoutRequest): SaveLoadoutRequest {
  const parsed = SaveLoadoutRequestSchema.safeParse({ ...request, name: request.name.trim() });
  if (!parsed.success) {
    throw new SaveRejected(
      request.name.trim() ? "The loadout data is malformed." : "Give the loadout a name first.",
    );
  }
  return parsed.data;
}

/** The player's loadouts, last changed first. */
export async function listMyLoadouts(uid: string): Promise<Loadout[]> {
  const snap = await getDocs(
    query(
      collection(getFirebase().db, LOADOUTS),
      where("ownerId", "==", uid),
      orderBy("updatedAt", "desc"),
    ),
  );
  return snap.docs.flatMap((d) => toLoadout(d.data()) ?? []);
}

/** Null when it's missing or belongs to someone else (the rules deny both). */
export async function getMyLoadout(loadoutId: string): Promise<Loadout | null> {
  try {
    return toLoadout((await getDoc(doc(getFirebase().db, LOADOUTS, loadoutId))).data());
  } catch (err) {
    if (denied(err)) return null;
    throw err;
  }
}

/** Creates a loadout and returns its id. */
export async function createLoadout(uid: string, request: SaveLoadoutRequest): Promise<string> {
  const data = checked(request);
  const ref = doc(collection(getFirebase().db, LOADOUTS));
  await setDoc(ref, {
    id: ref.id,
    ownerId: uid,
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateLoadout(loadoutId: string, request: SaveLoadoutRequest) {
  const data = checked(request);
  await updateDoc(doc(getFirebase().db, LOADOUTS, loadoutId), {
    name: data.name,
    builds: data.builds,
    updatedAt: serverTimestamp(),
  });
}

/** Deletes a loadout together with its shared copy, if any. Its builds stay. */
export async function deleteLoadout(loadoutId: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.delete(doc(db, LOADOUTS, loadoutId));
  batch.delete(doc(db, SHARED, loadoutId));
  batch.delete(morePieces(loadoutId));
  await batch.commit();
}

/** When the loadout was last shared, or null if it isn't. */
export async function sharedAt(loadoutId: string): Promise<number | null> {
  const data = (await getDoc(doc(getFirebase().db, SHARED, loadoutId))).data();
  const t: unknown = data?.updatedAt;
  return t instanceof Timestamp ? t.toMillis() : null;
}

/** A copy of a saved build for a shared loadout. */
function pieceOf(build: SavedBuild): PublishedLoadoutPiece {
  return {
    buildId: build.id,
    kind: buildKind(build),
    itemId: buildItemId(build),
    name: build.name,
    gameDataVersion: build.gameDataVersion,
    schemaVersion: build.schemaVersion,
    calculationVersion: build.calculationVersion,
    configuration: build.configuration,
  };
}

/**
 * Shares the saved loadout, or replaces what's shared: a copy of each of its builds as they
 * are saved now. Every build must exist and have no problems.
 */
export async function shareLoadout(uid: string, loadoutId: string): Promise<void> {
  const { db } = getFirebase();
  const ref = doc(db, SHARED, loadoutId);
  const [loadout, existing] = await Promise.all([getMyLoadout(loadoutId), getDoc(ref)]);
  if (!loadout) throw new CommunityError("Save this loadout before sharing it.");
  const slots = LOADOUT_SLOTS.filter((slot) => loadout.builds[slot]);
  if (slots.length === 0) throw new CommunityError("Choose at least one build first.");
  // Read back what's saved: the rules compare each copy with it.
  const builds = await Promise.all(slots.map((slot) => getMySavedBuild(loadout.builds[slot]!)));
  const pieces: Partial<Record<LoadoutSlot, PublishedLoadoutPiece>> = {};
  const problems: string[] = [];
  slots.forEach((slot, i) => {
    const build = builds[i];
    if (!build) problems.push(`the ${LOADOUT_SLOT_LABELS[slot]} build was deleted`);
    else if (!build.validation.valid) problems.push(`"${build.name}" has problems to fix`);
    else pieces[slot] = pieceOf(build);
  });
  if (problems.length > 0) {
    throw new CommunityError(`It can't be shared yet: ${problems.join(", ")}.`);
  }

  // Rules read each piece's saved build: the heavy weapon and Archwing pieces go in a second
  // document so neither write reads more than ten documents.
  const pick = (list: readonly LoadoutSlot[]) =>
    Object.fromEntries(list.flatMap((slot) => (pieces[slot] ? [[slot, pieces[slot]]] : [])));
  const more = pick(LOADOUT_MORE_SLOTS);
  const batch = writeBatch(db);
  batch.set(ref, {
    id: loadoutId,
    authorId: uid,
    name: loadout.name,
    pieces: pick(LOADOUT_MAIN_SLOTS),
    createdAt: existing.data()?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (Object.keys(more).length > 0) {
    batch.set(morePieces(loadoutId), { authorId: uid, pieces: more, updatedAt: serverTimestamp() });
  } else {
    batch.delete(morePieces(loadoutId));
  }
  batch.set(doc(db, "activity", uid), { publishedAt: serverTimestamp() }, { merge: true });
  try {
    await batch.commit();
  } catch (err) {
    if (!denied(err)) throw err;
    throw new CommunityError(
      `The loadout couldn't be shared. You need a public name and a confirmed email. ${WAIT}`,
    );
  }
}

export async function unshareLoadout(loadoutId: string): Promise<void> {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.delete(doc(db, SHARED, loadoutId));
  batch.delete(morePieces(loadoutId));
  await batch.commit();
}
