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
  COMMENT_MAX,
  PUBLISH_VISIBILITIES,
  REPORT_REASONS,
  RESERVED_NAMES,
  WEAPON_GOALS,
} from "@cephalon-forge/shared";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  deleteField,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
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
  kind: "warframe",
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
    const weapon: Record<string, unknown> = { ...saved("a-soma", "alice") };
    delete weapon.warframeId;
    await setDoc(doc(store, "builds/a-soma"), { ...weapon, kind: "primary", itemId: "soma-prime" });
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
    const goals = [...rules.matchAll(/d\.goal in\s*\[([^\]]*)\]/g)].map((m) =>
      [...m[1]!.matchAll(/'([^']+)'/g)].map((g) => g[1]!),
    );
    expect(goals).toEqual([Object.keys(BUILD_GOALS), Object.keys(WEAPON_GOALS)]);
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

  it("publishes weapon builds with their weapon and a weapon goal", async () => {
    const weapon = (overrides: Record<string, unknown> = {}) => {
      const d: Record<string, unknown> = published("a-soma", "alice", {
        kind: "primary",
        itemId: "soma-prime",
        goal: "critical",
        ...overrides,
      });
      if (!("warframeId" in overrides)) delete d.warframeId;
      return d;
    };
    const publishWeapon = (d: Record<string, unknown>) => {
      const store = db("alice");
      const batch = writeBatch(store);
      batch.set(doc(store, "published", "a-soma"), d);
      batch.set(doc(store, "activity", "alice"), { publishedAt: now() }, { merge: true });
      return batch.commit();
    };
    for (const change of [
      { goal: "nuke" },
      { itemId: "braton" },
      { kind: "melee" },
      { kind: "warframe" },
      { warframeId: "saryn-prime" },
    ])
      await assertFails(publishWeapon(weapon(change)));
    // A Warframe build can't be shared as a weapon build, or with a weapon goal.
    await assertFails(publish(db("alice"), "a1", "alice", { kind: "primary" }));
    await assertFails(publish(db("alice"), "a1", "alice", { goal: "critical" }));
    await assertSucceeds(publishWeapon(weapon()));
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
      { likeCount: 1 },
      { picked: true },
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

  it("says a shared build is a remix only if its saved copy is one", async () => {
    await admin((store) =>
      setDoc(doc(store, "builds/a-copy"), { ...saved("a-copy", "alice"), basedOn: "b9" }),
    );
    await assertFails(publish(db("alice"), "a-copy", "alice", { basedOn: "b9", remix: true }));
    await admin((store) =>
      setDoc(doc(store, "builds/a-remix"), {
        ...saved("a-remix", "alice"),
        basedOn: "b9",
        remix: true,
      }),
    );
    await assertFails(publish(db("alice"), "a-remix", "alice", { basedOn: "b9" }));
    await assertSucceeds(publish(db("alice"), "a-remix", "alice", { basedOn: "b9", remix: true }));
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

/** Adds or takes back a like, with the count. `count` and `sharedAt` can be forged. */
function like(
  store: Db,
  uid: string,
  on: boolean,
  { count = on ? 1 : -1, sharedAt = LONG_AGO as unknown, build = "a-live" } = {},
) {
  const batch = writeBatch(store);
  const ref = doc(store, "likes", `${build}_${uid}`);
  if (on) batch.set(ref, { buildId: build, uid, sharedAt });
  else batch.delete(ref);
  if (count) batch.update(doc(store, "published", build), { likeCount: increment(count) });
  return batch.commit();
}

const likeCount = async () =>
  (await getDoc(doc(db(null), "published/a-live"))).data()!.likeCount as number;

describe("likes", () => {
  it("counts one like per player, which they can take back", async () => {
    await assertSucceeds(like(db("bob"), "bob", true));
    await assertFails(like(db("bob"), "bob", true));
    await assertSucceeds(like(db("carol"), "carol", true));
    expect(await likeCount()).toBe(2);
    await assertSucceeds(like(db("bob"), "bob", false));
    await assertFails(like(db("bob"), "bob", false));
    expect(await likeCount()).toBe(1);
  });

  it("refuses a count without a like, a like without a count, and wrong counts", async () => {
    const store = db("bob");
    await assertFails(updateDoc(doc(store, "published/a-live"), { likeCount: increment(1) }));
    await assertFails(like(store, "bob", true, { count: 0 }));
    await assertFails(like(store, "bob", true, { count: 5 }));
    await assertFails(like(store, "bob", true, { count: -1 }));
    await assertFails(like(store, "carol", true));
    await assertFails(like(store, "bob", true, { sharedAt: now() }));
    await assertFails(
      updateDoc(doc(store, "published/a-live"), { likeCount: increment(1), name: "Hacked" }),
    );
    await assertSucceeds(like(store, "bob", true));
    await assertFails(like(store, "bob", false, { count: 0 }));
    await assertFails(like(store, "bob", false, { count: 1 }));
  });

  it("refuses the author, unverified, blocked and signed-out players", async () => {
    await assertFails(like(db("alice"), "alice", true));
    await assertFails(like(db("bob", false), "bob", true));
    await assertFails(like(db(null), "bob", true));
    await admin((store) => setDoc(doc(store, "publishBlocks/bob"), {}));
    await assertFails(like(db("bob"), "bob", true));
  });

  it("starts over when a build is shared again", async () => {
    await assertSucceeds(like(db("bob"), "bob", true));
    const again = Timestamp.fromMillis(LONG_AGO.toMillis() + 5000);
    await admin((store) =>
      setDoc(
        doc(store, "published/a-live"),
        published("a-live", "alice", { createdAt: again, updatedAt: again }),
      ),
    );
    // The old like can't lower the new count.
    await assertFails(like(db("bob"), "bob", false));
    await assertSucceeds(like(db("bob"), "bob", true, { sharedAt: again }));
    expect(await likeCount()).toBe(1);
  });

  it("keeps likes private, and survives the author's updates", async () => {
    await assertSucceeds(like(db("bob"), "bob", true));
    await assertSucceeds(getDoc(doc(db("bob"), "likes/a-live_bob")));
    await assertFails(getDoc(doc(db("alice"), "likes/a-live_bob")));
    await admin((store) => setDoc(doc(store, "builds/a-live"), saved("a-live", "alice")));
    const update = (overrides: object) =>
      publish(db("alice"), "a-live", "alice", { createdAt: LONG_AGO, ...overrides });
    await assertFails(update({}));
    await assertFails(update({ likeCount: 50 }));
    await assertSucceeds(update({ likeCount: 1 }));
  });
});

describe("moderators", () => {
  const block = (uid: string, id: string, kind = "build") =>
    setDoc(doc(db(uid), "publishBlocks", id), {
      kind,
      label: "Nuke Saryn",
      by: uid,
      createdAt: now(),
    });

  beforeEach(async () => {
    await admin((store) => setDoc(doc(store, "moderators/mo"), {}));
    await assertSucceeds(report(db("bob"), "a-live", "bob"));
  });

  it("can't be self-appointed, and need a verified email", async () => {
    await assertFails(setDoc(doc(db("bob"), "moderators/bob"), {}));
    await assertFails(setDoc(doc(db("mo"), "moderators/bob"), {}));
    await assertFails(getDoc(doc(db("bob"), "moderators/mo")));
    await assertSucceeds(getDoc(doc(db("mo"), "moderators/mo")));
    await assertFails(deleteDoc(doc(db("mo", false), "published/a-live")));
  });

  it("read and close reports", async () => {
    const open = (uid: string) =>
      query(collection(db(uid), "reports"), where("status", "==", "open"), limit(100));
    await assertSucceeds(getDocs(open("mo")));
    await assertFails(getDocs(open("alice")));
    const ref = doc(db("mo"), "reports/a-live_bob");
    await assertFails(updateDoc(ref, { status: "closed", details: "edited" }));
    await assertFails(updateDoc(doc(db("bob"), "reports/a-live_bob"), { status: "closed" }));
    await assertSucceeds(updateDoc(ref, { status: "closed" }));
  });

  it("pick builds, until the author updates them", async () => {
    const ref = doc(db("mo"), "published/a-live");
    await assertFails(updateDoc(doc(db("alice"), "published/a-live"), { picked: true }));
    await assertFails(updateDoc(ref, { picked: "yes" }));
    await assertFails(updateDoc(ref, { picked: true, name: "Edited" }));
    await assertFails(updateDoc(ref, { likeCount: 99 }));
    await assertSucceeds(updateDoc(ref, { picked: true }));
    await assertSucceeds(like(db("bob"), "bob", true));
    await admin((store) => setDoc(doc(store, "builds/a-live"), saved("a-live", "alice")));
    const update = { createdAt: LONG_AGO, likeCount: 1 };
    await assertFails(publish(db("alice"), "a-live", "alice", { ...update, picked: true }));
    await assertSucceeds(publish(db("alice"), "a-live", "alice", update));
    await assertSucceeds(updateDoc(ref, { picked: true }));
    await assertSucceeds(updateDoc(ref, { picked: deleteField() }));
  });

  it("remove and block builds and players, but not other moderators", async () => {
    await assertFails(block("bob", "a-live"));
    await assertFails(block("mo", "mo", "player"));
    await assertSucceeds(block("mo", "a-live"));
    await assertSucceeds(block("mo", "alice", "player"));
    await assertFails(getDocs(collection(db("bob"), "publishBlocks")));
    await assertSucceeds(getDocs(collection(db("mo"), "publishBlocks")));
    const theirs = query(collection(db("mo"), "published"), where("authorId", "==", "alice"));
    await assertSucceeds(getDocs(theirs));
    await assertSucceeds(deleteDoc(doc(db("mo"), "published/a-live")));
    await assertFails(publish(db("alice"), "a1", "alice"));
    await assertFails(deleteDoc(doc(db("alice"), "publishBlocks/alice")));
    await assertSucceeds(deleteDoc(doc(db("mo"), "publishBlocks/alice")));
    await assertSucceeds(publish(db("alice"), "a1", "alice"));
  });

  it("take a name away for good", async () => {
    const remove = (uid: string) => {
      const store = db(uid);
      const batch = writeBatch(store);
      batch.delete(doc(store, "profiles/alice"));
      batch.update(doc(store, "usernames/alice"), { uid: "removed" });
      return batch.commit();
    };
    await assertFails(remove("bob"));
    await assertFails(remove("alice"));
    await assertFails(updateDoc(doc(db("mo"), "usernames/alice"), { uid: "mo" }));
    await assertSucceeds(remove("mo"));
    await assertFails(claimName(db("alice"), "alice", "alice"));
    await assertSucceeds(claimName(db("alice"), "alice", "Alicia"));
  });
});

describe("comments", () => {
  const thread = { threadAt: LONG_AGO, createdAt: LONG_AGO };

  function comment(
    store: Db,
    uid: string,
    id: string,
    overrides: Record<string, unknown> = {},
    { build = "a-live", stamp = true } = {},
  ) {
    const batch = writeBatch(store);
    batch.set(doc(store, "published", build, "comments", id), {
      authorId: uid,
      text: "Nice build.",
      threadAt: now(),
      createdAt: now(),
      ...overrides,
    });
    if (stamp) batch.set(doc(store, "activity", uid), { commentedAt: now() }, { merge: true });
    return batch.commit();
  }
  const at = (store: Db, id: string) => doc(store, "published/a-live/comments", id);
  const reportComment = (uid: string, id: string) => {
    const store = db(uid);
    const batch = writeBatch(store);
    batch.set(doc(store, "reports", `${id}_${uid}`), {
      buildId: "a-live",
      commentId: id,
      reporterId: uid,
      reason: "offensive",
      details: "",
      status: "open",
      createdAt: now(),
    });
    batch.set(doc(store, "activity", uid), { reportedAt: now() }, { merge: true });
    return batch.commit();
  };

  beforeEach(() =>
    admin(async (store) => {
      await setDoc(at(store, "first"), { authorId: "bob", text: "Hi", ...thread });
      await setDoc(at(store, "answer"), {
        authorId: "alice",
        text: "Hello",
        replyTo: "first",
        ...thread,
      });
      await setDoc(doc(store, "moderators/mo"), {});
    }),
  );

  it("are written by verified players with a name, and read by anyone", async () => {
    await assertSucceeds(comment(db("bob"), "bob", "c1"));
    await assertSucceeds(comment(db("alice"), "alice", "c2", { text: "x".repeat(COMMENT_MAX) }));
    const list = (n?: number) =>
      getDocs(
        query(
          collection(db(null), "published/a-live/comments"),
          orderBy("threadAt", "desc"),
          orderBy("createdAt"),
          ...(n ? [limit(n)] : []),
        ),
      );
    await assertSucceeds(list(50));
    await assertFails(list(51));
    await assertFails(list());
  });

  it("refuse unverified, nameless, blocked and signed-out players", async () => {
    await assertFails(comment(db("bob", false), "bob", "c1"));
    await assertFails(comment(db("carol"), "carol", "c1"));
    await assertFails(comment(db(null), "bob", "c1"));
    await admin((store) => setDoc(doc(store, "publishBlocks/bob"), {}));
    await assertFails(comment(db("bob"), "bob", "c1"));
  });

  it("refuse bad texts, forged fields and builds that aren't shared", async () => {
    for (const bad of [
      { text: "" },
      { text: " \n " },
      { text: "x".repeat(COMMENT_MAX + 1) },
      { text: 5 },
      { authorId: "alice" },
      { createdAt: LONG_AGO },
      { threadAt: LONG_AGO },
      { extra: true },
    ]) {
      await assertFails(comment(db("bob"), "bob", "c1", bad));
    }
    await assertFails(comment(db("bob"), "bob", "c1", {}, { build: "a1" }));
  });

  it("need a wait in between, and can't be edited", async () => {
    await assertFails(comment(db("bob"), "bob", "c1", {}, { stamp: false }));
    await assertSucceeds(comment(db("bob"), "bob", "c1"));
    await assertFails(comment(db("bob"), "bob", "c2"));
    await assertFails(updateDoc(at(db("bob"), "c1"), { text: "Changed" }));
  });

  it("can answer a first comment only, in its thread", async () => {
    const reply = (id: string, replyTo: string, threadAt: unknown = LONG_AGO) =>
      comment(db("bob"), "bob", id, { replyTo, threadAt });
    await assertFails(reply("r1", "first", now()));
    await assertFails(reply("r1", "answer"));
    await assertFails(reply("r1", "missing"));
    await assertSucceeds(reply("r1", "first"));
  });

  it("are deleted by their writer, the build's author or a moderator", async () => {
    await assertFails(deleteDoc(at(db("carol"), "first")));
    await assertFails(deleteDoc(at(db(null), "first")));
    await assertFails(deleteDoc(at(db("bob"), "answer")));
    await assertSucceeds(deleteDoc(at(db("mo"), "answer")));
    await assertSucceeds(deleteDoc(at(db("alice"), "first")));
    await assertSucceeds(comment(db("bob"), "bob", "c1"));
    await assertSucceeds(deleteDoc(at(db("bob"), "c1")));
  });

  it("disappear with their build, except for moderators", async () => {
    await assertSucceeds(getDoc(at(db(null), "first")));
    await admin((store) => deleteDoc(doc(store, "published/a-live")));
    await assertFails(getDoc(at(db("bob"), "first")));
    await assertSucceeds(getDoc(at(db("mo"), "first")));
    const byBob = (uid: string) =>
      getDocs(query(collectionGroup(db(uid), "comments"), where("authorId", "==", "bob")));
    await assertSucceeds(byBob("mo"));
    await assertFails(byBob("bob"));
    await assertSucceeds(deleteDoc(at(db("bob"), "first")));
  });

  it("are reported once per player, not by their writer", async () => {
    await assertSucceeds(reportComment("alice", "first"));
    await assertFails(reportComment("bob", "first"));
    await assertFails(reportComment("bob", "missing"));
    await assertFails(report(db("carol"), "a-live", "carol", { commentId: "first" }));
    await assertSucceeds(reportComment("carol", "first"));
  });
});

describe("player build counts", () => {
  it("are kept from browsers: only the server reads and writes them", async () => {
    await admin(async (store) => {
      await setDoc(doc(store, "communityStats/saryn-prime"), { goals: {} });
      await setDoc(doc(store, "moderators/mo"), {});
    });
    // Not even moderators.
    for (const store of [db("bob"), db(null), db("mo")]) {
      await assertFails(getDoc(doc(store, "communityStats/saryn-prime")));
      await assertFails(getDocs(collection(store, "communityStats")));
      await assertFails(setDoc(doc(store, "communityStats/saryn-prime"), { goals: {} }));
    }
  });
});
