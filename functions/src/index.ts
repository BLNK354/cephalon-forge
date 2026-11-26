/**
 * Cloud Functions entry point.
 *
 * Shared code from the workspace (engine, schemas, game data) is bundled into
 * lib/index.js by esbuild, so the deployed function doesn't depend on
 * workspace packages being installable.
 */
import { initializeApp } from "firebase-admin/app";
import { CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { SCHEMA_VERSION } from "@cephalon-forge/shared";
import { onRequest } from "firebase-functions/v2/https";

initializeApp();

export { saveBuild, updateBuild, deleteBuild } from "./builds/handlers";

/** Health check proving the functions emulator runs and workspace code is bundled. */
export const health = onRequest((_req, res) => {
  res.json({
    ok: true,
    service: "cephalon-forge-functions",
    schemaVersion: SCHEMA_VERSION,
    calculationVersion: CALCULATION_VERSION,
  });
});
