import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions/v2";
import type { z } from "zod";
import {
  DeleteBuildRequestSchema,
  MAX_BUILDS_PER_USER,
  SaveBuildRequestSchema,
  UpdateBuildRequestSchema,
  type SaveBuildResponse,
} from "@cephalon-forge/shared";
import { BuildRejected, prepareBuild } from "./prepare";

/*
 * The Admin SDK bypasses Firestore rules, so every handler here checks
 * authentication, input shape and ownership itself before touching data.
 */

const BUILDS = "builds";
const USERS = "users";

function requireUid(request: CallableRequest): string {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in to save builds.");
  return uid;
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpsError("invalid-argument", "The build data is malformed.", {
      issues: result.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`),
    });
  }
  return result.data;
}

function toHttpsError(err: unknown): never {
  if (err instanceof HttpsError) throw err;
  if (err instanceof BuildRejected) {
    throw new HttpsError(
      err.reason === "outdated-data" ? "failed-precondition" : "invalid-argument",
      err.message,
    );
  }
  logger.error("Unexpected build operation failure", err);
  throw new HttpsError("internal", "Something went wrong saving the build.");
}

export const saveBuild = onCall(async (request): Promise<SaveBuildResponse> => {
  const uid = requireUid(request);
  const input = parse(SaveBuildRequestSchema, request.data);
  try {
    const now = Date.now();
    const fields = prepareBuild(input, now);
    const db = getFirestore();

    const count = await db.collection(BUILDS).where("ownerId", "==", uid).count().get();
    if (count.data().count >= MAX_BUILDS_PER_USER) {
      throw new HttpsError(
        "resource-exhausted",
        `You can keep up to ${MAX_BUILDS_PER_USER} builds. Delete one first.`,
      );
    }

    const ref = db.collection(BUILDS).doc();
    const userRef = db.collection(USERS).doc(uid);
    await db.runTransaction(async (tx) => {
      const user = await tx.get(userRef);
      tx.create(ref, { ...fields, id: ref.id, ownerId: uid, createdAt: now });
      // Minimal user record: no email or profile data is stored.
      if (user.exists) tx.update(userRef, { updatedAt: now });
      else tx.create(userRef, { createdAt: now, updatedAt: now });
    });

    return { buildId: ref.id, valid: fields.validation.valid };
  } catch (err) {
    toHttpsError(err);
  }
});

export const updateBuild = onCall(async (request): Promise<SaveBuildResponse> => {
  const uid = requireUid(request);
  const { buildId, ...input } = parse(UpdateBuildRequestSchema, request.data);
  try {
    const fields = prepareBuild(input, Date.now());
    const db = getFirestore();
    const ref = db.collection(BUILDS).doc(buildId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      // Same answer for "missing" and "someone else's", so ids can't be probed.
      if (!snap.exists || snap.get("ownerId") !== uid) {
        throw new HttpsError("not-found", "Build not found.");
      }
      tx.update(ref, { ...fields });
    });

    return { buildId, valid: fields.validation.valid };
  } catch (err) {
    toHttpsError(err);
  }
});

export const deleteBuild = onCall(async (request): Promise<{ deleted: true }> => {
  const uid = requireUid(request);
  const { buildId } = parse(DeleteBuildRequestSchema, request.data);
  try {
    const db = getFirestore();
    const ref = db.collection(BUILDS).doc(buildId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.get("ownerId") !== uid) {
        throw new HttpsError("not-found", "Build not found.");
      }
      tx.delete(ref);
    });
    return { deleted: true };
  } catch (err) {
    toHttpsError(err);
  }
});
