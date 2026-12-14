import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { EMULATOR_HOST, EMULATOR_PORTS, firebaseConfig, useEmulators } from "./config";

/*
 * Firebase with full access, for the sign-up code routes only. Everything else goes
 * through firestore.rules. The key is the one real secret: server env only, never
 * NEXT_PUBLIC_*. Null when it isn't set up.
 */
export function getAdminApp(): App | null {
  const name = "admin";
  const existing = getApps().find((a) => a.name === name);
  if (existing) return existing;

  if (useEmulators) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST = `${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`;
    process.env.FIRESTORE_EMULATOR_HOST = `${EMULATOR_HOST}:${EMULATOR_PORTS.firestore}`;
    // There's no key here; without this it spends seconds looking for one on Google Cloud.
    process.env.METADATA_SERVER_DETECTION = "none";
    return initializeApp({ projectId: firebaseConfig.projectId }, name);
  }
  const key = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!key) return null;
  return initializeApp({ credential: cert(JSON.parse(key)) }, name);
}
