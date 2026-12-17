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
  blockingSaveErrors,
  CALCULATION_VERSION,
  type BuildCalculationResult,
} from "@cephalon-forge/build-engine";
import {
  SaveBuildRequestSchema,
  SavedWarframeBuildSchema,
  SCHEMA_VERSION,
  type SaveBuildRequest,
  type SavedWarframeBuild,
} from "@cephalon-forge/shared";
import { getFirebase } from "@/lib/firebase/client";

/*
 * Saved-build access, straight to Firestore (the free Spark plan has no Cloud
 * Functions). Firestore rules are the server-side guard: owner-only, private,
 * exact document shape, size limits and server timestamps. This module adds
 * the checks rules can't do, using the build engine, before every write.
 */

const BUILDS = "builds";

/** The part of an engine result that saving looks at. */
export type SaveCheck = Pick<BuildCalculationResult, "valid" | "errors" | "warnings">;

export class SaveRejected extends Error {}

/** Checks a build before saving. Throws SaveRejected with a readable message. */
function checkBeforeSave(request: SaveBuildRequest, result: SaveCheck) {
  const parsed = SaveBuildRequestSchema.safeParse(request);
  if (!parsed.success) throw new SaveRejected("The build data is malformed.");
  if (!parsed.data.name.trim()) throw new SaveRejected("Give the build a name first.");
  const blocking = blockingSaveErrors(result);
  if (blocking.length > 0) throw new SaveRejected(blocking.map((e) => e.message).join(" "));
  return parsed.data;
}

function storedFields(request: SaveBuildRequest, result: SaveCheck) {
  return {
    name: request.name.trim(),
    gameDataVersion: request.gameDataVersion,
    schemaVersion: SCHEMA_VERSION,
    calculationVersion: CALCULATION_VERSION,
    configuration: request.configuration,
    validation: {
      valid: result.valid,
      errorCount: result.errors.length,
      warningCount: result.warnings.length,
    },
    visibility: "private" as const,
    updatedAt: serverTimestamp(),
  };
}

/** Creates a new private build owned by `uid`. Returns its id. */
export async function createBuild(
  uid: string,
  request: SaveBuildRequest,
  result: SaveCheck,
  basedOn?: string,
  /** Made with the remix panel. Only kept with `basedOn`. */
  remix = false,
): Promise<string> {
  const checked = checkBeforeSave(request, result);
  const ref = doc(collection(getFirebase().db, BUILDS));
  await setDoc(ref, {
    ...storedFields(checked, result),
    id: ref.id,
    ownerId: uid,
    warframeId: checked.warframeId,
    ...(basedOn && { basedOn }),
    ...(basedOn && remix && { remix: true }),
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Overwrites the editable fields of an existing build. Rules keep owner, id and Warframe fixed. */
export async function updateBuild(
  buildId: string,
  request: SaveBuildRequest,
  result: SaveCheck,
): Promise<void> {
  const checked = checkBeforeSave(request, result);
  await updateDoc(doc(getFirebase().db, BUILDS, buildId), storedFields(checked, result));
}

/** Deletes a build together with its public copy, if it was shared. */
export async function deleteBuild(buildId: string): Promise<void> {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.delete(doc(db, BUILDS, buildId));
  batch.delete(doc(db, "published", buildId));
  await batch.commit();
}

/** Firestore stores server timestamps; the app model uses epoch milliseconds. */
function toModel(data: DocumentData): SavedWarframeBuild | null {
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  const parsed = SavedWarframeBuildSchema.safeParse({
    ...data,
    createdAt: millis(data.createdAt),
    updatedAt: millis(data.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}

export async function listMyBuilds(uid: string): Promise<SavedWarframeBuild[]> {
  const snap = await getDocs(
    query(
      collection(getFirebase().db, BUILDS),
      where("ownerId", "==", uid),
      orderBy("updatedAt", "desc"),
    ),
  );
  // Skip (rather than crash on) any document that doesn't match the current schema.
  return snap.docs.flatMap((d) => {
    const build = toModel(d.data());
    return build ? [build] : [];
  });
}

/** Returns null when the build is missing or belongs to someone else (rules deny both). */
export async function getMyBuild(buildId: string): Promise<SavedWarframeBuild | null> {
  try {
    const snap = await getDoc(doc(getFirebase().db, BUILDS, buildId));
    return snap.exists() ? toModel(snap.data()) : null;
  } catch (err) {
    if ((err as { code?: string }).code === "permission-denied") return null;
    throw err;
  }
}

/** A readable message for a failed save or delete. */
export function buildErrorMessage(err: unknown): string {
  if (err instanceof SaveRejected) return err.message;
  switch ((err as { code?: string }).code) {
    case "permission-denied":
      return "That wasn't allowed. The build may not be yours, or you may need to sign in again.";
    case "unavailable":
      return "Couldn't reach the database. Check your connection and try again.";
    case "resource-exhausted":
      return "The free usage limit for today has been reached. Try again tomorrow.";
    default:
      return "Something went wrong. Please try again.";
  }
}
