import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { LOADOUT_MAIN_SLOTS, LOADOUT_MORE_SLOTS, LOADOUT_SLOTS } from "@cephalon-forge/shared";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Loadouts and shared loadouts. Own project id, because test files run in parallel and
// each one clears its database.
const rules = readFileSync(resolve(import.meta.dirname, "../../firestore.rules"), "utf8");
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-cephalon-forge-loadouts",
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

const configuration = {
  orokinReactor: true,
  slots: [{ slotId: "mod-1", modId: "intensify", rank: 5 }],
  shards: [],
  arcanes: [],
};

/** A saved build of any kind: Warframe builds have `warframeId`, the others `kind` and `itemId`. */
function saved(id: string, ownerId: string, kind: string, itemId: string, valid = true) {
  return {
    id,
    ownerId,
    name: `${itemId} build`,
    ...(kind === "warframe" ? { warframeId: itemId } : { kind, itemId }),
    gameDataVersion: "v6",
    schemaVersion: 1,
    calculationVersion: "0.3.0",
    configuration,
    validation: { valid, errorCount: valid ? 0 : 1, warningCount: 0 },
    visibility: "private",
    createdAt: LONG_AGO,
    updatedAt: LONG_AGO,
  };
}

/** Alice's builds, one per piece. */
const ALICE_BUILDS = {
  warframe: saved("a-wf", "alice", "warframe", "saryn-prime"),
  primary: saved("a-pri", "alice", "primary", "soma-prime"),
  secondary: saved("a-sec", "alice", "secondary", "lex-prime"),
  melee: saved("a-mel", "alice", "melee", "orthos-prime"),
  companion: saved("a-com", "alice", "companion", "carrier-prime"),
  companionWeapon: saved("a-cw", "alice", "primary", "vulcax"),
  heavyWeapon: saved("a-hw", "alice", "arch-gun", "kuva-ayanga"),
  archwing: saved("a-aw", "alice", "archwing", "amesha"),
  archGun: saved("a-ag", "alice", "arch-gun", "imperator"),
  archMelee: saved("a-am", "alice", "arch-melee", "kaszas"),
  necramech: saved("a-nm", "alice", "necramech", "voidrig"),
  kdrive: saved("a-kd", "alice", "k-drive", "bad-baby"),
  operator: saved("a-op", "alice", "amp", "raplak-prism"),
  railjack: saved("a-rj", "alice", "railjack", "railjack"),
};

const piece = (b: ReturnType<typeof saved>) => ({
  buildId: b.id,
  kind: "kind" in b ? b.kind : "warframe",
  itemId: "itemId" in b ? b.itemId : b.warframeId,
  name: b.name,
  gameDataVersion: b.gameDataVersion,
  schemaVersion: b.schemaVersion,
  calculationVersion: b.calculationVersion,
  configuration: b.configuration,
});

const loadout = (id: string, ownerId: string, overrides: Record<string, unknown> = {}) => ({
  id,
  ownerId,
  name: "Steel Path",
  builds: { warframe: "a-wf", primary: "a-pri" },
  createdAt: now(),
  updatedAt: now(),
  ...overrides,
});

function share(
  store: Db,
  id: string,
  uid: string,
  overrides: Record<string, unknown> = {},
  stamp = true,
  more?: Record<string, unknown>,
) {
  const batch = writeBatch(store);
  if (more) {
    batch.set(doc(store, "publishedLoadouts", id, "more", "pieces"), {
      authorId: uid,
      updatedAt: now(),
      ...more,
    });
  }
  batch.set(doc(store, "publishedLoadouts", id), {
    id,
    authorId: uid,
    name: "Steel Path",
    pieces: { warframe: piece(ALICE_BUILDS.warframe) },
    createdAt: now(),
    updatedAt: now(),
    ...overrides,
  });
  if (stamp) batch.set(doc(store, "activity", uid), { publishedAt: now() }, { merge: true });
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
    for (const b of Object.values(ALICE_BUILDS)) await setDoc(doc(store, "builds", b.id), b);
    await setDoc(
      doc(store, "builds/a-draft"),
      saved("a-draft", "alice", "warframe", "saryn", false),
    );
    await setDoc(doc(store, "builds/b-wf"), saved("b-wf", "bob", "warframe", "mesa"));
    await setDoc(
      doc(store, "loadouts/a-old"),
      loadout("a-old", "alice", { createdAt: LONG_AGO, updatedAt: LONG_AGO }),
    );
  });
});

describe("loadouts", () => {
  it("are private to their owner", async () => {
    await assertSucceeds(getDoc(doc(db("alice"), "loadouts/a-old")));
    await assertFails(getDoc(doc(db("bob"), "loadouts/a-old")));
    await assertFails(getDoc(doc(db(null), "loadouts/a-old")));
    await assertSucceeds(
      getDocs(query(collection(db("alice"), "loadouts"), where("ownerId", "==", "alice"))),
    );
    await assertFails(getDocs(collection(db("bob"), "loadouts")));
  });

  it("are created with a name and a build id for any of the fourteen pieces", async () => {
    const builds = Object.fromEntries(LOADOUT_SLOTS.map((s) => [s, ALICE_BUILDS[s].id]));
    await assertSucceeds(setDoc(doc(db("alice"), "loadouts/l1"), loadout("l1", "alice")));
    await assertSucceeds(
      setDoc(doc(db("alice"), "loadouts/l2"), loadout("l2", "alice", { builds })),
    );
    await assertSucceeds(
      setDoc(doc(db("alice"), "loadouts/l3"), loadout("l3", "alice", { builds: {} })),
    );
  });

  it("refuse other owners, odd names, unknown pieces and extra fields", async () => {
    for (const [id, data] of [
      ["x1", loadout("x1", "bob")],
      ["x2", loadout("other", "alice")],
      ["x3", loadout("x3", "alice", { name: "   " })],
      ["x4", loadout("x4", "alice", { name: "x".repeat(81) })],
      ["x5", loadout("x5", "alice", { builds: { plexus: "a-wf" } })],
      ["x6", loadout("x6", "alice", { builds: { warframe: "" } })],
      ["x7", loadout("x7", "alice", { builds: { warframe: 5 } })],
      ["x8", loadout("x8", "alice", { builds: "a-wf" })],
      ["x9", loadout("x9", "alice", { visibility: "public" })],
      ["x10", loadout("x10", "alice", { createdAt: LONG_AGO })],
    ] as const) {
      await assertFails(setDoc(doc(db("alice"), "loadouts", id), data));
    }
  });

  it("are renamed and changed by their owner only, keeping id and creation time", async () => {
    const store = db("alice");
    await assertSucceeds(
      updateDoc(doc(store, "loadouts/a-old"), {
        name: "Eidolons",
        builds: { melee: "a-mel" },
        updatedAt: now(),
      }),
    );
    await assertFails(
      updateDoc(doc(store, "loadouts/a-old"), { createdAt: now(), updatedAt: now() }),
    );
    await assertFails(updateDoc(doc(store, "loadouts/a-old"), { id: "other", updatedAt: now() }));
    await assertFails(
      updateDoc(doc(db("bob"), "loadouts/a-old"), { name: "Mine", updatedAt: now() }),
    );
  });

  it("are deleted by their owner, with their shared copy", async () => {
    await assertFails(deleteDoc(doc(db("bob"), "loadouts/a-old")));
    const store = db("alice");
    const batch = writeBatch(store);
    batch.delete(doc(store, "loadouts/a-old"));
    batch.delete(doc(store, "publishedLoadouts/a-old"));
    await assertSucceeds(batch.commit());
  });
});

describe("shared loadouts", () => {
  it("copy the author's own builds and are readable by anyone with the link", async () => {
    await assertSucceeds(share(db("alice"), "a-old", "alice"));
    const snap = await assertSucceeds(getDoc(doc(db(null), "publishedLoadouts/a-old")));
    expect(snap.data()?.pieces.warframe.itemId).toBe("saryn-prime");
  });

  it("can hold all six pieces at once, each with every slot filled", async () => {
    // Rules stop after a set number of steps: full builds must still fit.
    const full = {
      orokinReactor: true,
      slots: Array.from({ length: 12 }, (_, i) => ({
        slotId: `mod-${i + 1}`,
        modId: `mod-${i}`,
        rank: 10,
        polarityOverride: "madurai",
      })),
      shards: Array.from({ length: 5 }, (_, i) => ({
        slotId: `shard-${i + 1}`,
        shardId: "crimson",
        effectId: "strength",
        tauforged: true,
      })),
      arcanes: [
        { slotId: "arcane-1", arcaneId: "arcane-energize", rank: 5 },
        { slotId: "arcane-2", arcaneId: "arcane-grace", rank: 5 },
      ],
    };
    await admin(async (store) => {
      for (const b of Object.values(ALICE_BUILDS)) {
        await updateDoc(doc(store, "builds", b.id), { configuration: full });
      }
    });
    const pieces = (slots: readonly (keyof typeof ALICE_BUILDS)[]) =>
      Object.fromEntries(
        slots.map((slot) => [slot, { ...piece(ALICE_BUILDS[slot]), configuration: full }]),
      );
    // All fourteen: six in the loadout; the heavy weapon, vehicle, Operator and Railjack pieces
    // in more/pieces. That's the most reads one batch makes: nineteen of the twenty rules allow.
    await assertSucceeds(
      share(db("alice"), "a-old", "alice", { pieces: pieces(LOADOUT_MAIN_SLOTS) }, true, {
        pieces: pieces(LOADOUT_MORE_SLOTS),
      }),
    );
    const more = await getDoc(doc(db(null), "publishedLoadouts/a-old/more/pieces"));
    expect(Object.keys(more.data()?.pieces).sort()).toEqual([...LOADOUT_MORE_SLOTS].sort());
  });

  it("need a verified email, a public name and the wait between publishes", async () => {
    await assertFails(share(db("alice", false), "a-old", "alice"));
    await admin((store) => deleteDoc(doc(store, "profiles/alice")));
    await assertFails(share(db("alice"), "a-old", "alice"));
  });

  it("refuse the wait being skipped", async () => {
    await assertFails(share(db("alice"), "a-old", "alice", {}, false));
  });

  it("refuse changed, draft, missing and other people's builds", async () => {
    const wf = piece(ALICE_BUILDS.warframe);
    for (const pieces of [
      { warframe: { ...wf, name: "Renamed" } },
      { warframe: { ...wf, itemId: "mesa" } },
      { warframe: { ...wf, kind: "primary" } },
      { warframe: { ...wf, configuration: { ...configuration, orokinReactor: false } } },
      { warframe: { ...wf, extra: true } },
      { warframe: piece(saved("a-draft", "alice", "warframe", "saryn", false)) },
      { warframe: { ...wf, buildId: "nope" } },
      { warframe: piece(saved("b-wf", "bob", "warframe", "mesa")) },
      { archwing: wf },
      { heavyWeapon: piece(ALICE_BUILDS.heavyWeapon) },
    ]) {
      await assertFails(share(db("alice"), "a-old", "alice", { pieces }));
    }
  });

  it("refuse another author or a wrong id", async () => {
    await assertFails(share(db("bob"), "a-old", "alice"));
    await assertFails(share(db("alice"), "a-old", "alice", { id: "other" }));
    await assertFails(share(db("alice"), "a-old", "alice", { name: " " }));
  });

  it("are updated and unshared by their author only", async () => {
    await assertSucceeds(share(db("alice"), "a-old", "alice"));
    await admin((store) => updateDoc(doc(store, "activity/alice"), { publishedAt: LONG_AGO }));
    const snap = await getDoc(doc(db("alice"), "publishedLoadouts/a-old"));
    await assertSucceeds(
      share(db("alice"), "a-old", "alice", {
        createdAt: snap.data()?.createdAt,
        pieces: { primary: piece(ALICE_BUILDS.primary) },
      }),
    );
    await assertFails(deleteDoc(doc(db("bob"), "publishedLoadouts/a-old")));
    await assertSucceeds(deleteDoc(doc(db("alice"), "publishedLoadouts/a-old")));
  });

  it("are listed for their author, not for others", async () => {
    await assertSucceeds(share(db("alice"), "a-old", "alice"));
    await assertSucceeds(
      getDocs(
        query(collection(db("alice"), "publishedLoadouts"), where("authorId", "==", "alice")),
      ),
    );
    await assertFails(getDocs(collection(db("bob"), "publishedLoadouts")));
  });

  it("keep the heavy weapon and Archwing pieces in more/pieces, shared in the same batch", async () => {
    const more = (overrides: Record<string, unknown> = {}) => ({
      pieces: {
        archwing: piece(ALICE_BUILDS.archwing),
        heavyWeapon: piece(ALICE_BUILDS.heavyWeapon),
      },
      ...overrides,
    });
    // With no main pieces at all.
    await assertSucceeds(share(db("alice"), "a-old", "alice", { pieces: {} }, true, more()));
    await admin((store) => updateDoc(doc(store, "activity/alice"), { publishedAt: LONG_AGO }));

    for (const bad of [
      more({ pieces: { warframe: piece(ALICE_BUILDS.warframe) } }),
      more({ pieces: { archwing: { ...piece(ALICE_BUILDS.archwing), name: "Renamed" } } }),
      more({ pieces: { archGun: piece(saved("b-wf", "bob", "warframe", "mesa")) } }),
      more({ pieces: {} }),
      more({ authorId: "bob" }),
      more({ extra: true }),
    ]) {
      await assertFails(share(db("alice"), "a-old", "alice", {}, true, bad));
    }

    // Not on its own: the loadout must be shared in the same write.
    await assertFails(
      setDoc(doc(db("alice"), "publishedLoadouts/a-old/more/pieces"), {
        authorId: "alice",
        updatedAt: now(),
        ...more(),
      }),
    );
    await assertFails(
      setDoc(doc(db("alice"), "publishedLoadouts/a-old/more/other"), {
        authorId: "alice",
        updatedAt: now(),
        ...more(),
      }),
    );
  });

  it("let anyone read more/pieces, and only the author delete it", async () => {
    await assertSucceeds(
      share(db("alice"), "a-old", "alice", {}, true, {
        pieces: { archMelee: piece(ALICE_BUILDS.archMelee) },
      }),
    );
    await assertSucceeds(getDoc(doc(db(null), "publishedLoadouts/a-old/more/pieces")));
    await assertFails(deleteDoc(doc(db("bob"), "publishedLoadouts/a-old/more/pieces")));
    const store = db("alice");
    const batch = writeBatch(store);
    batch.delete(doc(store, "publishedLoadouts/a-old"));
    batch.delete(doc(store, "publishedLoadouts/a-old/more/pieces"));
    await assertSucceeds(batch.commit());
  });
});
