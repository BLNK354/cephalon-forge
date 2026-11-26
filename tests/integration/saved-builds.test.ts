import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  where,
} from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createConfiguration, setMod } from "@cephalon-forge/build-engine";
import { getWarframe, manifest } from "@cephalon-forge/game-data";
import {
  SavedWarframeBuildSchema,
  type SaveBuildRequest,
  type SaveBuildResponse,
} from "@cephalon-forge/shared";

// Runs against real Auth, Firestore and Functions emulators (see `pnpm test:integration`).
const PROJECT_ID = "demo-cephalon-forge";
const HOST = "127.0.0.1";

interface Client {
  app: FirebaseApp;
  uid: string;
  call: <T>(name: string, data: unknown) => Promise<T>;
  db: ReturnType<typeof getFirestore>;
}

const apps: FirebaseApp[] = [];

async function client(name: string, signIn = true): Promise<Client> {
  const app = initializeApp(
    { apiKey: "demo-api-key", projectId: PROJECT_ID },
    `${name}-${Date.now()}`,
  );
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${HOST}:9099`, { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, HOST, 8080);
  const functions = getFunctions(app, "us-central1");
  connectFunctionsEmulator(functions, HOST, 5001);

  let uid = "";
  if (signIn) {
    const cred = await createUserWithEmailAndPassword(
      auth,
      `${name}-${Date.now()}@example.test`,
      "test-password-1",
    );
    uid = cred.user.uid;
  }
  const call = async <T>(fn: string, data: unknown) =>
    (await httpsCallable(functions, fn)(data)).data as T;
  return { app, uid, call, db };
}

const saryn = getWarframe("saryn-prime")!;
const request = (overrides: Partial<SaveBuildRequest> = {}): SaveBuildRequest => ({
  name: "Nuke Saryn",
  warframeId: saryn.id,
  gameDataVersion: manifest.version,
  configuration: setMod(createConfiguration(saryn), "mod-1", "intensify", 5),
  ...overrides,
});

/** The callable error code, e.g. "functions/not-found". */
async function errorCode(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "no-error";
  } catch (err) {
    return (err as { code?: string }).code ?? String(err);
  }
}

let alice: Client;
let bob: Client;
let anon: Client;

beforeAll(async () => {
  [alice, bob, anon] = await Promise.all([client("alice"), client("bob"), client("anon", false)]);
});

afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)));
});

describe("saving", () => {
  it("rejects signed-out users", async () => {
    expect(await errorCode(anon.call("saveBuild", request()))).toBe("functions/unauthenticated");
  });

  it("saves a private build owned by the caller, with versions stamped", async () => {
    const { buildId, valid } = await alice.call<SaveBuildResponse>("saveBuild", request());
    expect(valid).toBe(true);

    const snap = await getDoc(doc(alice.db, "builds", buildId));
    const saved = SavedWarframeBuildSchema.parse(snap.data());
    expect(saved).toMatchObject({
      id: buildId,
      ownerId: alice.uid,
      visibility: "private",
      gameDataVersion: manifest.version,
      warframeId: "saryn-prime",
    });
  });

  it("rejects a client trying to set the owner", async () => {
    const forged = { ...request(), ownerId: bob.uid };
    expect(await errorCode(alice.call("saveBuild", forged))).toBe("functions/invalid-argument");
  });

  it("rejects unknown mods and outdated data releases", async () => {
    const badMod = request({
      configuration: setMod(createConfiguration(saryn), "mod-1", "nope", 0),
    });
    expect(await errorCode(alice.call("saveBuild", badMod))).toBe("functions/invalid-argument");
    expect(await errorCode(alice.call("saveBuild", request({ gameDataVersion: "v0" })))).toBe(
      "functions/failed-precondition",
    );
  });

  it("saves a work-in-progress build with problems, marked invalid", async () => {
    let c = setMod(createConfiguration(saryn), "mod-1", "intensify", 5);
    c = setMod(c, "mod-2", "umbral-intensify", 5);
    const { valid } = await alice.call<SaveBuildResponse>(
      "saveBuild",
      request({ configuration: c }),
    );
    expect(valid).toBe(false);
  });
});

describe("privacy and ownership", () => {
  let buildId: string;

  beforeAll(async () => {
    ({ buildId } = await alice.call<SaveBuildResponse>(
      "saveBuild",
      request({ name: "Alice only" }),
    ));
  });

  it("lets the owner list their builds", async () => {
    const mine = await getDocs(
      query(collection(alice.db, "builds"), where("ownerId", "==", alice.uid)),
    );
    expect(mine.docs.map((d) => d.id)).toContain(buildId);
  });

  it("hides the build from another user", async () => {
    expect(await errorCode(getDoc(doc(bob.db, "builds", buildId)))).toBe("permission-denied");
  });

  it("stops another user from updating or deleting it", async () => {
    expect(await errorCode(bob.call("updateBuild", { ...request(), buildId }))).toBe(
      "functions/not-found",
    );
    expect(await errorCode(bob.call("deleteBuild", { buildId }))).toBe("functions/not-found");
    const still = await getDoc(doc(alice.db, "builds", buildId));
    expect(still.get("name")).toBe("Alice only");
  });
});

describe("editing and deleting", () => {
  it("updates the owner's build", async () => {
    const { buildId } = await alice.call<SaveBuildResponse>(
      "saveBuild",
      request({ name: "Before" }),
    );
    const before = (await getDoc(doc(alice.db, "builds", buildId))).data()!;

    await alice.call("updateBuild", { ...request({ name: "After" }), buildId });
    const after = (await getDoc(doc(alice.db, "builds", buildId))).data()!;
    expect(after.name).toBe("After");
    expect(after.createdAt).toBe(before.createdAt);
    expect(after.ownerId).toBe(alice.uid);
  });

  it("deletes the owner's build", async () => {
    const { buildId } = await alice.call<SaveBuildResponse>("saveBuild", request({ name: "Temp" }));
    await alice.call("deleteBuild", { buildId });
    const mine = await getDocs(
      query(collection(alice.db, "builds"), where("ownerId", "==", alice.uid)),
    );
    expect(mine.docs.map((d) => d.id)).not.toContain(buildId);
    // A missing build reads exactly like someone else's: denied, so ids can't be probed.
    expect(await errorCode(getDoc(doc(alice.db, "builds", buildId)))).toBe("permission-denied");
  });

  it("returns not-found for a build that doesn't exist", async () => {
    expect(await errorCode(alice.call("deleteBuild", { buildId: "does-not-exist" }))).toBe(
      "functions/not-found",
    );
  });
});
