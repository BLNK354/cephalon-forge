/**
 * Firebase web config, read from NEXT_PUBLIC_* env vars (see .env.example).
 *
 * These values identify the project; they are not secrets. Access is protected
 * by Security Rules and backend checks, not by hiding this config.
 *
 * With no env set, the app falls back to a "demo-" project id, which the
 * Firebase emulators accept without any real Firebase project.
 */
export const DEMO_PROJECT_ID = "demo-cephalon-forge";

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "demo-api-key",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? `${DEMO_PROJECT_ID}.firebaseapp.com`,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? DEMO_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? `${DEMO_PROJECT_ID}.appspot.com`,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "demo-app-id",
};

export const useEmulators = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";

/** Emulator ports; keep in sync with firebase.json. */
export const EMULATOR_HOST = "127.0.0.1";
export const EMULATOR_PORTS = {
  auth: 9099,
  firestore: 8080,
  functions: 5001,
  storage: 9199,
} as const;

export const FUNCTIONS_REGION = "us-central1";
