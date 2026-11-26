import { collection, doc, getDoc, getDocs, orderBy, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
  SavedWarframeBuildSchema,
  type DeleteBuildRequest,
  type SaveBuildRequest,
  type SaveBuildResponse,
  type SavedWarframeBuild,
  type UpdateBuildRequest,
} from "@cephalon-forge/shared";
import { getFirebase } from "@/lib/firebase/client";

/*
 * Saved-build access. Reads go straight to Firestore (rules allow owners only);
 * every write goes through a Cloud Function that checks auth, ownership and input.
 */

function callable<Req, Res>(name: string) {
  return async (data: Req): Promise<Res> => {
    const fn = httpsCallable<Req, Res>(getFirebase().functions, name);
    return (await fn(data)).data;
  };
}

export const createBuild = callable<SaveBuildRequest, SaveBuildResponse>("saveBuild");
export const updateBuild = callable<UpdateBuildRequest, SaveBuildResponse>("updateBuild");
export const deleteBuild = callable<DeleteBuildRequest, { deleted: true }>("deleteBuild");

export async function listMyBuilds(uid: string): Promise<SavedWarframeBuild[]> {
  const { db } = getFirebase();
  const snap = await getDocs(
    query(collection(db, "builds"), where("ownerId", "==", uid), orderBy("updatedAt", "desc")),
  );
  // Skip (rather than crash on) any document that doesn't match the current schema.
  return snap.docs.flatMap((d) => {
    const parsed = SavedWarframeBuildSchema.safeParse(d.data());
    return parsed.success ? [parsed.data] : [];
  });
}

/** Returns null when the build is missing or belongs to someone else (rules deny both). */
export async function getMyBuild(buildId: string): Promise<SavedWarframeBuild | null> {
  try {
    const snap = await getDoc(doc(getFirebase().db, "builds", buildId));
    if (!snap.exists()) return null;
    const parsed = SavedWarframeBuildSchema.safeParse(snap.data());
    return parsed.success ? parsed.data : null;
  } catch (err) {
    if ((err as { code?: string }).code === "permission-denied") return null;
    throw err;
  }
}

/** A readable message for a failed callable. */
export function buildErrorMessage(err: unknown): string {
  const e = err as { code?: string; message?: string };
  switch (e.code) {
    case "functions/unauthenticated":
      return "Sign in to save builds.";
    case "functions/not-found":
      return "This build no longer exists or isn't yours.";
    case "functions/failed-precondition":
    case "functions/invalid-argument":
    case "functions/resource-exhausted":
      return e.message ?? "The build couldn't be saved.";
    default:
      return "Something went wrong. Please try again.";
  }
}
