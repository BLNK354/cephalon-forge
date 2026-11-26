/**
 * Cloud Functions entry point.
 *
 * Shared code from the workspace is bundled into lib/index.js by esbuild, so the
 * deployed function doesn't depend on workspace packages being installable.
 *
 * Reminder for later milestones: the Admin SDK bypasses Firestore rules, so
 * every function that writes must check auth, ownership and input itself.
 */
import { CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { SCHEMA_VERSION } from "@cephalon-forge/shared";
import { onRequest } from "firebase-functions/v2/https";

/** Health check proving the functions emulator runs and workspace code is bundled. */
export const health = onRequest((_req, res) => {
  res.json({
    ok: true,
    service: "cephalon-forge-functions",
    schemaVersion: SCHEMA_VERSION,
    calculationVersion: CALCULATION_VERSION,
  });
});
