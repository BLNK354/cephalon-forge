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
  VEHICLES,
  AMP_CALCULATION_VERSION,
  RAILJACK_CALCULATION_VERSION,
  blockingSaveErrors,
  CALCULATION_VERSION,
  COMPANION_CALCULATION_VERSION,
  WEAPON_CALCULATION_VERSION,
  type BuildCalculationResult,
} from "@cephalon-forge/build-engine";
import {
  isWeaponBuildKind,
  SaveArchwingBuildRequestSchema,
  SavedArchwingBuildSchema,
  SaveBuildRequestSchema,
  SaveCompanionBuildRequestSchema,
  SavedCompanionBuildSchema,
  SavedNecramechBuildSchema,
  SavedKDriveBuildSchema,
  SaveNecramechBuildRequestSchema,
  SaveKDriveBuildRequestSchema,
  SaveAmpBuildRequestSchema,
  SavedAmpBuildSchema,
  SaveRailjackBuildRequestSchema,
  SavedRailjackBuildSchema,
  SavedWarframeBuildSchema,
  SavedWeaponBuildSchema,
  SaveWeaponBuildRequestSchema,
  SCHEMA_VERSION,
  type SaveArchwingBuildRequest,
  type SaveBuildRequest,
  type SavedArchwingBuild,
  type SaveCompanionBuildRequest,
  type SavedBuild,
  type SavedCompanionBuild,
  type SavedNecramechBuild,
  type SaveNecramechBuildRequest,
  type SaveKDriveBuildRequest,
  type SaveAmpBuildRequest,
  type SavedAmpBuild,
  type SaveRailjackBuildRequest,
  type SavedWarframeBuild,
  type SavedWeaponBuild,
  type SaveWeaponBuildRequest,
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

function checkWeaponBeforeSave(request: SaveWeaponBuildRequest, result: SaveCheck) {
  const parsed = SaveWeaponBuildRequestSchema.safeParse(request);
  if (!parsed.success) throw new SaveRejected("The build data is malformed.");
  if (!parsed.data.name.trim()) throw new SaveRejected("Give the build a name first.");
  const blocking = blockingSaveErrors(result);
  if (blocking.length > 0) throw new SaveRejected(blocking.map((e) => e.message).join(" "));
  return parsed.data;
}

function storedWeaponFields(request: SaveWeaponBuildRequest, result: SaveCheck) {
  return {
    ...storedFields({ ...request, warframeId: request.itemId }, result),
    calculationVersion: WEAPON_CALCULATION_VERSION,
  };
}

/** Creates a new private weapon build owned by `uid`. Returns its id. */
export async function createWeaponBuild(
  uid: string,
  request: SaveWeaponBuildRequest,
  result: SaveCheck,
  /** The shared build this copies or remixes, credited on the copy. */
  basedOn?: string,
  remix = false,
): Promise<string> {
  const checked = checkWeaponBeforeSave(request, result);
  const ref = doc(collection(getFirebase().db, BUILDS));
  await setDoc(ref, {
    ...storedWeaponFields(checked, result),
    id: ref.id,
    ownerId: uid,
    kind: checked.kind,
    itemId: checked.itemId,
    ...(basedOn && { basedOn }),
    ...(basedOn && remix && { remix: true }),
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Overwrites the editable fields of a weapon build. Rules keep owner, id, kind and weapon fixed. */
export async function updateWeaponBuild(
  buildId: string,
  request: SaveWeaponBuildRequest,
  result: SaveCheck,
): Promise<void> {
  const checked = checkWeaponBeforeSave(request, result);
  await updateDoc(doc(getFirebase().db, BUILDS, buildId), storedWeaponFields(checked, result));
}

function checkCompanionBeforeSave(request: SaveCompanionBuildRequest, result: SaveCheck) {
  const parsed = SaveCompanionBuildRequestSchema.safeParse(request);
  if (!parsed.success) throw new SaveRejected("The build data is malformed.");
  if (!parsed.data.name.trim()) throw new SaveRejected("Give the build a name first.");
  const blocking = blockingSaveErrors(result);
  if (blocking.length > 0) throw new SaveRejected(blocking.map((e) => e.message).join(" "));
  return parsed.data;
}

function storedCompanionFields(request: SaveCompanionBuildRequest, result: SaveCheck) {
  return {
    ...storedFields({ ...request, warframeId: request.itemId }, result),
    calculationVersion: COMPANION_CALCULATION_VERSION,
  };
}

/** Creates a new private companion build owned by `uid`. Returns its id. */
export async function createCompanionBuild(
  uid: string,
  request: SaveCompanionBuildRequest,
  result: SaveCheck,
): Promise<string> {
  const checked = checkCompanionBeforeSave(request, result);
  const ref = doc(collection(getFirebase().db, BUILDS));
  await setDoc(ref, {
    ...storedCompanionFields(checked, result),
    id: ref.id,
    ownerId: uid,
    kind: "companion",
    itemId: checked.itemId,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Overwrites the editable fields of a companion build. Rules keep owner, id, kind and companion fixed. */
export async function updateCompanionBuild(
  buildId: string,
  request: SaveCompanionBuildRequest,
  result: SaveCheck,
): Promise<void> {
  const checked = checkCompanionBeforeSave(request, result);
  await updateDoc(doc(getFirebase().db, BUILDS, buildId), storedCompanionFields(checked, result));
}

/** An Archwing, Necramech or K-Drive build: the same shape, told apart by `kind`. */
export type SaveVehicleBuildRequest =
  SaveArchwingBuildRequest | SaveNecramechBuildRequest | SaveKDriveBuildRequest;

const VEHICLE_REQUEST_SCHEMAS = {
  archwing: SaveArchwingBuildRequestSchema,
  necramech: SaveNecramechBuildRequestSchema,
  "k-drive": SaveKDriveBuildRequestSchema,
} as const;

function checkVehicleBeforeSave(request: SaveVehicleBuildRequest, result: SaveCheck) {
  const schema = VEHICLE_REQUEST_SCHEMAS[request.kind];
  const parsed = schema.safeParse(request);
  if (!parsed.success) throw new SaveRejected("The build data is malformed.");
  if (!parsed.data.name.trim()) throw new SaveRejected("Give the build a name first.");
  const blocking = blockingSaveErrors(result);
  if (blocking.length > 0) throw new SaveRejected(blocking.map((e) => e.message).join(" "));
  return parsed.data;
}

function storedVehicleFields(request: SaveVehicleBuildRequest, result: SaveCheck) {
  return {
    ...storedFields({ ...request, warframeId: request.itemId }, result),
    calculationVersion: VEHICLES[request.kind].calculationVersion,
  };
}

/** Creates a new private Archwing or Necramech build owned by `uid`. Returns its id. */
export async function createArchwingBuild(
  uid: string,
  request: SaveVehicleBuildRequest,
  result: SaveCheck,
): Promise<string> {
  const checked = checkVehicleBeforeSave(request, result);
  const ref = doc(collection(getFirebase().db, BUILDS));
  await setDoc(ref, {
    ...storedVehicleFields(checked, result),
    id: ref.id,
    ownerId: uid,
    kind: checked.kind,
    itemId: checked.itemId,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/**
 * Overwrites the editable fields of an Archwing or Necramech build. Rules keep owner, id,
 * kind and item fixed.
 */
export async function updateArchwingBuild(
  buildId: string,
  request: SaveVehicleBuildRequest,
  result: SaveCheck,
): Promise<void> {
  const checked = checkVehicleBeforeSave(request, result);
  await updateDoc(doc(getFirebase().db, BUILDS, buildId), storedVehicleFields(checked, result));
}

function checkAmpBeforeSave(request: SaveAmpBuildRequest, result: SaveCheck) {
  const parsed = SaveAmpBuildRequestSchema.safeParse(request);
  if (!parsed.success) throw new SaveRejected("The build data is malformed.");
  if (!parsed.data.name.trim()) throw new SaveRejected("Give the build a name first.");
  const blocking = blockingSaveErrors(result);
  if (blocking.length > 0) throw new SaveRejected(blocking.map((e) => e.message).join(" "));
  return parsed.data;
}

function storedAmpFields(request: SaveAmpBuildRequest, result: SaveCheck) {
  return {
    ...storedFields({ ...request, warframeId: request.itemId }, result),
    calculationVersion: AMP_CALCULATION_VERSION,
  };
}

/** Creates a new private Amp (Operator) build owned by `uid`. Returns its id. */
export async function createAmpBuild(
  uid: string,
  request: SaveAmpBuildRequest,
  result: SaveCheck,
): Promise<string> {
  const checked = checkAmpBeforeSave(request, result);
  const ref = doc(collection(getFirebase().db, BUILDS));
  await setDoc(ref, {
    ...storedAmpFields(checked, result),
    id: ref.id,
    ownerId: uid,
    kind: "amp",
    itemId: checked.itemId,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Overwrites the editable fields of an Amp build. Rules keep owner, id, kind and prism fixed. */
export async function updateAmpBuild(
  buildId: string,
  request: SaveAmpBuildRequest,
  result: SaveCheck,
): Promise<void> {
  const checked = checkAmpBeforeSave(request, result);
  await updateDoc(doc(getFirebase().db, BUILDS, buildId), storedAmpFields(checked, result));
}

function checkRailjackBeforeSave(request: SaveRailjackBuildRequest, result: SaveCheck) {
  const parsed = SaveRailjackBuildRequestSchema.safeParse(request);
  if (!parsed.success) throw new SaveRejected("The build data is malformed.");
  if (!parsed.data.name.trim()) throw new SaveRejected("Give the build a name first.");
  const blocking = blockingSaveErrors(result);
  if (blocking.length > 0) throw new SaveRejected(blocking.map((e) => e.message).join(" "));
  return parsed.data;
}

function storedRailjackFields(request: SaveRailjackBuildRequest, result: SaveCheck) {
  return {
    ...storedFields({ ...request, warframeId: request.itemId }, result),
    calculationVersion: RAILJACK_CALCULATION_VERSION,
  };
}

/** Creates a new private Railjack build owned by `uid`. Returns its id. */
export async function createRailjackBuild(
  uid: string,
  request: SaveRailjackBuildRequest,
  result: SaveCheck,
): Promise<string> {
  const checked = checkRailjackBeforeSave(request, result);
  const ref = doc(collection(getFirebase().db, BUILDS));
  await setDoc(ref, {
    ...storedRailjackFields(checked, result),
    id: ref.id,
    ownerId: uid,
    kind: "railjack",
    itemId: checked.itemId,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Overwrites the editable fields of a Railjack build. Rules keep owner, id, kind and item fixed. */
export async function updateRailjackBuild(
  buildId: string,
  request: SaveRailjackBuildRequest,
  result: SaveCheck,
): Promise<void> {
  const checked = checkRailjackBeforeSave(request, result);
  await updateDoc(doc(getFirebase().db, BUILDS, buildId), storedRailjackFields(checked, result));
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
function withMillis(data: DocumentData) {
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  return { ...data, createdAt: millis(data.createdAt), updatedAt: millis(data.updatedAt) };
}

/** A Warframe build, or null for weapon builds and documents that don't match the schema. */
function toModel(data: DocumentData): SavedWarframeBuild | null {
  if ("kind" in data) return null;
  const parsed = SavedWarframeBuildSchema.safeParse(withMillis(data));
  return parsed.success ? parsed.data : null;
}

/** Any kind of build, or null when the document doesn't match the schema. */
function toAnyModel(data: DocumentData): SavedBuild | null {
  if (!("kind" in data)) return toModel(data);
  const schema =
    data.kind === "companion"
      ? SavedCompanionBuildSchema
      : data.kind === "archwing"
        ? SavedArchwingBuildSchema
        : data.kind === "necramech"
          ? SavedNecramechBuildSchema
          : data.kind === "k-drive"
            ? SavedKDriveBuildSchema
            : data.kind === "amp"
              ? SavedAmpBuildSchema
              : data.kind === "railjack"
                ? SavedRailjackBuildSchema
                : SavedWeaponBuildSchema;
  const parsed = schema.safeParse(withMillis(data));
  return parsed.success ? parsed.data : null;
}

async function myBuildDocs(uid: string) {
  const snap = await getDocs(
    query(
      collection(getFirebase().db, BUILDS),
      where("ownerId", "==", uid),
      orderBy("updatedAt", "desc"),
    ),
  );
  return snap.docs.map((d) => d.data());
}

/** Every build the player saved, of any kind, newest first. */
export async function listAllMyBuilds(uid: string): Promise<SavedBuild[]> {
  return (await myBuildDocs(uid)).flatMap((d) => {
    const build = toAnyModel(d);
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

/** Any kind of saved build. Null when it's missing or belongs to someone else. */
export async function getMySavedBuild(buildId: string): Promise<SavedBuild | null> {
  try {
    const snap = await getDoc(doc(getFirebase().db, BUILDS, buildId));
    return snap.exists() ? toAnyModel(snap.data()) : null;
  } catch (err) {
    if ((err as { code?: string }).code === "permission-denied") return null;
    throw err;
  }
}

/** Null when the build is missing, isn't a weapon build or isn't the player's. */
export async function getMyWeaponBuild(buildId: string): Promise<SavedWeaponBuild | null> {
  const build = await getMySavedBuild(buildId);
  return build && "kind" in build && isWeaponBuildKind(build.kind)
    ? (build as SavedWeaponBuild)
    : null;
}

/** Null when the build is missing, isn't a companion build or isn't the player's. */
export async function getMyCompanionBuild(buildId: string): Promise<SavedCompanionBuild | null> {
  const build = await getMySavedBuild(buildId);
  return build && "kind" in build && build.kind === "companion" ? build : null;
}

/** Null when the build is missing, isn't an Archwing build or isn't the player's. */
export async function getMyArchwingBuild(buildId: string): Promise<SavedArchwingBuild | null> {
  const build = await getMySavedBuild(buildId);
  return build && "kind" in build && build.kind === "archwing" ? build : null;
}

/** Null when the build is missing, isn't a Necramech build or isn't the player's. */
export async function getMyNecramechBuild(buildId: string): Promise<SavedNecramechBuild | null> {
  const build = await getMySavedBuild(buildId);
  return build && "kind" in build && build.kind === "necramech" ? build : null;
}

/** Null when the build is missing, isn't an Amp build or isn't the player's. */
export async function getMyAmpBuild(buildId: string): Promise<SavedAmpBuild | null> {
  const build = await getMySavedBuild(buildId);
  return build && "kind" in build && build.kind === "amp" ? build : null;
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
