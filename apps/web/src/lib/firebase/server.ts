import { getApp, getApps, initializeApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore/lite";
import { EMULATOR_HOST, EMULATOR_PORTS, firebaseConfig, useEmulators } from "./config";

let db: Firestore | undefined;

/**
 * Firestore for server components. It has no special access: it reads as a
 * signed-out visitor, so it only sees what firestore.rules makes public.
 */
export function getPublicFirestore(): Firestore {
  if (db) return db;
  const name = "server";
  const app = getApps().some((a) => a.name === name)
    ? getApp(name)
    : initializeApp(firebaseConfig, name);
  db = getFirestore(app);
  if (useEmulators) connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);
  return db;
}
