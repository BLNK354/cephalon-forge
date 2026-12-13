import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  BUILD_CONTENT,
  BUILD_GOALS,
  PUBLISH_VISIBILITIES,
  REPORT_REASONS,
  RESERVED_NAMES,
} from "@cephalon-forge/shared";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Public names, published builds and reports. Own project id, because test files
// run in parallel and each one clears its database.
const rules = readFileSync(resolve(import.meta.dirname, "../../firestore.rules"), "utf8");
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-cephalon-forge-community",
    firestore: { rules },
  });
});

afterAll(async () => {
  await env.cleanup();
});

const db = (uid: string | null, verified = true) =>
  uid
    ? env.authenticatedContext(uid, { email_verified: verified }).firestore()
    : env.unauthenticatedContext().firestore();
type Db = ReturnType<typeof db>;

const LONG_AGO = Timestamp.fromMillis(1_700_000_000_000);
const now = serverTimestamp;

const content = {
  name: "Nuke Saryn",
  warframeId: "saryn-prime",
  gameDataVersion: "v2",
  schemaVersion: 1,
  calculationVersion: "0.3.0",
  configuration: {
    orokinReactor: true,
    slots: [{ slotId: "mod-1", modId: "intensify", rank: 5 }],
    shards: [],
    arcanes: [],
  },
};

const saved = (id: string, ownerId: string, valid = true) => ({
  ...content,
  id,
  ownerId,
  validation: { valid, errorCount: valid ? 0 : 1, warningCount: 0 },
  visibility: "private",
  createdAt: LONG_AGO,
  updatedAt: LONG_AGO,
});

const published = (id: string, authorId: string, overrides: Record<string, unknown> = {}) => ({
  ...content,
  id,
  authorId,
  description: "Spread spores, press 4.",
  goal: "nuke",
  content: "steel-path",
  visibility: "public",
  formaCount: 3,
  createdAt: now(),
  updatedAt: now(),
  ...overrides,
});

function publish(
  store: Db,
  id: string,
  uid: string,
  overrides: Record<string, unknown> = {},
  stamp: unknown = now(),
) {
  const batch = writeBatch(store);
  batch.set(doc(store, "published", id), published(id, uid, overrides));
  if (stamp) batch.set(doc(store, "activity", uid), { publishedAt: stamp }, { merge: true });
  return batch.commit();
}

function claimName(store: Db, uid: string, displayName: string, old?: string, createdAt?: unknown) {
  const nameKey = displayName.toLowerCase();
  const batch = writeBatch(store);
  batch.set(doc(store, "usernames", nameKey), { uid });
  if (old) batch.delete(doc(store, "usernames", old));
  batch.set(doc(store, "profiles", uid), {
    displayName,
    nameKey,
    createdAt: createdAt ?? now(),
    updatedAt: now(),
  });
  return batch.commit();
}

function report(store: Db, buildId: string, uid: string, overrides: Record<string, unknown> = {}) {
  const batch = writeBatch(store);
  batch.set(doc(store, "reports", `${buildId}_${uid}`), {
    buildId,
    reporterId: uid,
    reason: "spam",
    details: "",
    status: "open",
    createdAt: now(),
    ...overrides,
  });
  batch.set(doc(store, "activity", uid), { reportedAt: now() }, { merge: true });
  return batch.commit();
}

const admin = (work: (store: Db) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (ctx) => {
    await work(ctx.firestore() as Db);
  });

beforeEach(async () => {
  await env.clearFirestore();
  await admin(async (store) => {
    for (const uid of ["alice", "bob"]) {
      await setDoc(doc(store, "profiles", uid), {
        displayName: uid,
        nameKey: uid,
        createdAt: LONG_AGO,
        updatedAt: LONG_AGO,
      });
      await setDoc(doc(store, "usernames", uid), { uid });
    }
    await setDoc(doc(store, "builds/a1"), saved("a1", "alice"));
    await setDoc(doc(store, "builds/a-draft"), saved("a-draft", "alice", false));
    await setDoc(doc(store, "builds/c1"), saved("c1", "carol"));
    await setDoc(doc(store, "builds/a-live"), saved("a-live", "alice"));
    await setDoc(
      doc(store, "published/a-live"),
      published("a-live", "alice", { createdAt: LONG_AGO, updatedAt: LONG_AGO }),
    );
  });
});

describe("lists in the rules", () => {
  function listAfter(before: string): string[] {
    const list = new RegExp(`${before}\\s*\\[([^\\]]*)\\]`).exec(rules)?.[1] ?? "";
    return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
  }

  it("match the shared package", () => {
    expect(listAfter("d\\.goal in")).toEqual(Object.keys(BUILD_GOALS));
    expect(listAfter("d\\.content in")).toEqual(Object.keys(BUILD_CONTENT));
    expect(listAfter("d\\.visibility in")).toEqual([...PUBLISH_VISIBILITIES]);
    expect(listAfter("data\\.reason in")).toEqual(Object.keys(REPORT_REASONS));
    expect(listAfter("p\\.nameKey in")).toEqual([...RESERVED_NAMES]);
  });
});

describe("public names", () => {
  it("lets a verified player claim a free name, and anyone read it", async () => {
    await assertSucceeds(claimName(db("carol"), "carol", "Carol_99"));
    await assertSucceeds(getDoc(doc(db(null), "profiles/carol")));
    await assertSucceeds(getDoc(doc(db(null), "usernames/carol_99")));
  });

  it("doesn't let names be listed", async () => {
    await assertFails(getDocs(collection(db("alice"), "profiles")));
    await assertFails(getDocs(collection(db("alice"), "usernames")));
  });

  it("needs a verified email", async () => {
    await assertFails(claimName(db("carol", false), "carol", "Carol"));
    await assertFails(claimName(db(null), "carol", "Carol"));
  });

  it("refuses taken names, whatever the capitals, and other people's profiles", async () => {
    await assertFails(claimName(db("carol"), "carol", "ALICE"));
    await assertFails(claimName(db("carol"), "bob", "Bobby", "bob", LONG_AGO));
  });

  it("refuses reserved and malformed names", async () => {
    for (const name of ["Admin", "ab", "x".repeat(25), "two words", "<b>ash"])
      await assertFails(claimName(db("carol"), "carol", name));
  });

  it("frees the old name on a rename, and allows no hoarding", async () => {
    // Taking a new name without giving up the old one.
    await assertFails(claimName(db("alice"), "alice", "Alice2", undefined, LONG_AGO));
    await assertFails(setDoc(doc(db("bob"), "usernames/spare"), { uid: "bob" }));
    await assertSucceeds(claimName(db("bob"), "bob", "Bobby", "bob", LONG_AGO));
    await assertSucceeds(claimName(db("carol"), "carol", "Bob"));
  });

  it("won't free a name that's still in use or someone else's", async () => {
    await assertFails(deleteDoc(doc(db("alice"), "usernames/alice")));
    await assertFails(deleteDoc(doc(db("bob"), "usernames/alice")));
  });
});

describe("publishing", () => {
  it("publishes the author's own valid build, readable by anyone with the link", async () => {
    await assertSucceeds(publish(db("alice"), "a1", "alice"));
    await assertSucceeds(getDoc(doc(db(null), "published/a1")));
  });

  it("needs a verified email and a public name", async () => {
    await assertFails(publish(db("alice", false), "a1", "alice"));
    await assertFails(publish(db("carol"), "c1", "carol"));
  });

  it("refuses drafts, missing builds and other people's builds", async () => {
    await assertFails(publish(db("alice"), "a-draft", "alice"));
    await assertFails(publish(db("alice"), "nope", "alice"));
    await assertFails(publish(db("bob"), "a1", "bob"));
    await assertFails(publish(db("bob"), "a1", "alice"));
  });

  it("refuses a copy that differs from the saved build", async () => {
    for (const change of [
      { name: "Other" },
      { warframeId: "frost" },
      { gameDataVersion: "v9" },
      { configuration: { ...content.configuration, orokinReactor: false } },
    ])
      await assertFails(publish(db("alice"), "a1", "alice", change));
  });

  it("refuses bad details and extra fields", async () => {
    for (const change of [
      { goal: "win" },
      { content: "raids" },
      { visibility: "private" },
      { description: "x".repeat(1001) },
      { description: 4 },
      { formaCount: -1 },
      { likes: 999 },
      { terms: "saryn" },
      { terms: Array.from({ length: 151 }, () => "a") },
      { terms: ["x".repeat(2501)] },
      { basedOn: "someone-elses" },
      { createdAt: LONG_AGO },
      { updatedAt: LONG_AGO },
    ])
      await assertFails(publish(db("alice"), "a1", "alice", change));
  });

  it("accepts search terms, and the source of a copied build", async () => {
    await admin((store) =>
      setDoc(doc(store, "builds/a-copy"), { ...saved("a-copy", "alice"), basedOn: "b9" }),
    );
    await assertFails(publish(db("alice"), "a-copy", "alice"));
    await assertSucceeds(
      publish(db("alice"), "a-copy", "alice", { basedOn: "b9", terms: ["nu", "nuke"] }),
    );
  });

  it("makes players wait between publishes", async () => {
    await assertFails(publish(db("alice"), "a1", "alice", {}, null));
    await assertFails(publish(db("alice"), "a1", "alice", {}, LONG_AGO));
    await assertSucceeds(publish(db("alice"), "a1", "alice"));
    await assertFails(publish(db("alice"), "a-live", "alice", { createdAt: LONG_AGO }));
    await assertFails(deleteDoc(doc(db("alice"), "activity/alice")));
    await assertFails(setDoc(doc(db("alice"), "activity/alice"), {}));
  });

  it("lets only the author update, keeping the first publish date", async () => {
    await assertFails(publish(db("alice"), "a-live", "alice"));
    await assertFails(publish(db("bob"), "a-live", "bob", { createdAt: LONG_AGO }));
    await assertSucceeds(
      publish(db("alice"), "a-live", "alice", { createdAt: LONG_AGO, visibility: "unlisted" }),
    );
  });

  it("stops blocked players and blocked builds", async () => {
    await admin((store) => setDoc(doc(store, "publishBlocks/a1"), {}));
    await assertFails(publish(db("alice"), "a1", "alice"));
    await admin(async (store) => {
      await deleteDoc(doc(store, "publishBlocks/a1"));
      await setDoc(doc(store, "publishBlocks/alice"), {});
    });
    await assertFails(publish(db("alice"), "a1", "alice"));
    await assertFails(deleteDoc(doc(db("alice"), "publishBlocks/alice")));
  });

  it("lets only the author unpublish, and deleting an unpublished build works too", async () => {
    await assertFails(deleteDoc(doc(db("bob"), "published/a-live")));
    await assertFails(deleteDoc(doc(db(null), "published/a-live")));
    await assertSucceeds(deleteDoc(doc(db("alice"), "published/a-live")));
    await assertSucceeds(deleteDoc(doc(db("alice"), "published/never-published")));
  });

  it("lists public builds for anyone, a page at a time, and never unlisted ones", async () => {
    const list = (...filters: Parameters<typeof query>[1][]) =>
      getDocs(query(collection(db(null), "published"), ...filters));
    const open = where("visibility", "==", "public");
    await assertSucceeds(list(open, limit(25)));
    await assertSucceeds(list(open, where("goal", "==", "nuke"), limit(25)));
    await assertFails(list(open));
    await assertFails(list(open, limit(51)));
    await assertFails(list(limit(25)));
    await assertFails(list(where("visibility", "==", "unlisted"), limit(25)));
  });

  it("lists all of a player's own published builds only to them", async () => {
    const mine = (uid: string) =>
      query(collection(db(uid), "published"), where("authorId", "==", "alice"));
    await assertSucceeds(getDocs(mine("alice")));
    await assertFails(getDocs(mine("bob")));
    await assertFails(getDocs(collection(db("alice"), "published")));
  });
});

describe("reports", () => {
  it("takes one report per player per build", async () => {
    await assertSucceeds(report(db("bob"), "a-live", "bob"));
    await assertSucceeds(getDoc(doc(db("bob"), "reports/a-live_bob")));
    await assertFails(report(db("bob"), "a-live", "bob"));
  });

  it("keeps reports private to the reporter", async () => {
    await assertSucceeds(report(db("bob"), "a-live", "bob"));
    await assertFails(getDoc(doc(db("alice"), "reports/a-live_bob")));
    await assertFails(getDocs(collection(db("bob"), "reports")));
    await assertFails(deleteDoc(doc(db("bob"), "reports/a-live_bob")));
  });

  it("refuses unverified, forged, own-build and malformed reports", async () => {
    await assertFails(report(db("bob", false), "a-live", "bob"));
    await assertFails(report(db("bob"), "a-live", "carol"));
    await assertFails(report(db("alice"), "a-live", "alice"));
    await assertFails(report(db("bob"), "not-published", "bob"));
    await assertFails(report(db("bob"), "a-live", "bob", { reason: "meh" }));
    await assertFails(report(db("bob"), "a-live", "bob", { details: "x".repeat(501) }));
    await assertFails(report(db("bob"), "a-live", "bob", { status: "closed" }));
  });
});
