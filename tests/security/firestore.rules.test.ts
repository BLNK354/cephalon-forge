import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

// Runs against the Firestore emulator. Start it via `pnpm test:rules` from the repo root.
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-cephalon-forge",
    firestore: {
      rules: readFileSync(resolve(import.meta.dirname, "../../firestore.rules"), "utf8"),
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  // Seed data as the Admin SDK would, bypassing rules.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "builds/alice-build"), { ownerId: "alice", name: "Alice's build" });
    await setDoc(doc(db, "users/alice"), { displayName: "Alice" });
    await setDoc(doc(db, "system/gameDataCurrent"), { currentVersion: "v1", updatedAt: 1 });
  });
});

describe("builds", () => {
  it("lets the owner read their build", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertSucceeds(getDoc(doc(db, "builds/alice-build")));
  });

  it("blocks another user from reading a private build", async () => {
    const db = env.authenticatedContext("bob").firestore();
    await assertFails(getDoc(doc(db, "builds/alice-build")));
  });

  it("blocks signed-out reads", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "builds/alice-build")));
  });

  it("blocks direct client writes, even by the owner", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(setDoc(doc(db, "builds/new-build"), { ownerId: "alice" }));
    await assertFails(setDoc(doc(db, "builds/alice-build"), { ownerId: "alice", name: "edit" }));
    await assertFails(deleteDoc(doc(db, "builds/alice-build")));
  });
});

describe("listing builds", () => {
  it("lets a user list their own builds (the My builds query)", async () => {
    const db = env.authenticatedContext("alice").firestore();
    const q = query(
      collection(db, "builds"),
      where("ownerId", "==", "alice"),
      orderBy("updatedAt", "desc"),
    );
    await assertSucceeds(getDocs(q));
  });

  it("blocks listing someone else's builds", async () => {
    const db = env.authenticatedContext("bob").firestore();
    await assertFails(getDocs(query(collection(db, "builds"), where("ownerId", "==", "alice"))));
  });

  it("blocks listing all builds without an owner filter", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(getDocs(collection(db, "builds")));
  });
});

describe("users", () => {
  it("lets a user read only their own profile", async () => {
    await assertSucceeds(getDoc(doc(env.authenticatedContext("alice").firestore(), "users/alice")));
    await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "users/alice")));
  });

  it("blocks client profile writes", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(setDoc(doc(db, "users/alice"), { role: "admin" }));
  });
});

describe("system/gameDataCurrent", () => {
  it("is publicly readable but not writable", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, "system/gameDataCurrent")));
    const authed = env.authenticatedContext("alice").firestore();
    await assertFails(setDoc(doc(authed, "system/gameDataCurrent"), { currentVersion: "evil" }));
  });
});

describe("unknown collections", () => {
  it("are denied by default", async () => {
    const db = env.authenticatedContext("alice").firestore();
    await assertFails(getDoc(doc(db, "secrets/anything")));
    await assertFails(setDoc(doc(db, "secrets/anything"), { x: 1 }));
  });
});
