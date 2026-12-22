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
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

// Runs against the Firestore emulator. Start it via `pnpm test:rules` from the repo root.
// The app has no backend functions (free Spark plan), so these rules are the
// only server-side protection for saved builds.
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

/** A complete build document as the client writes it. */
function build(owner: string, id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    ownerId: owner,
    name: "Nuke Saryn",
    warframeId: "saryn-prime",
    gameDataVersion: "v1",
    schemaVersion: 1,
    calculationVersion: "0.2.0",
    configuration: {
      orokinReactor: true,
      slots: [{ slotId: "mod-1", modId: "intensify", rank: 5 }],
      shards: [],
      arcanes: [],
    },
    validation: { valid: true, errorCount: 0, warningCount: 0 },
    visibility: "private",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

const db = (uid: string | null) =>
  uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

beforeEach(async () => {
  await env.clearFirestore();
  // Seed data directly, bypassing rules.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const admin = ctx.firestore();
    const stamp = Timestamp.fromMillis(1_700_000_000_000);
    await setDoc(
      doc(admin, "builds/alice-build"),
      build("alice", "alice-build", { createdAt: stamp, updatedAt: stamp }),
    );
    await setDoc(doc(admin, "users/alice"), { createdAt: stamp });
    await setDoc(doc(admin, "system/gameDataCurrent"), { currentVersion: "v1", updatedAt: 1 });
  });
});

describe("reading builds", () => {
  it("lets the owner read their build", async () => {
    await assertSucceeds(getDoc(doc(db("alice"), "builds/alice-build")));
  });

  it("blocks another user and signed-out users", async () => {
    await assertFails(getDoc(doc(db("bob"), "builds/alice-build")));
    await assertFails(getDoc(doc(db(null), "builds/alice-build")));
  });

  it("lets a user list only their own builds", async () => {
    const mine = query(
      collection(db("alice"), "builds"),
      where("ownerId", "==", "alice"),
      orderBy("updatedAt", "desc"),
    );
    await assertSucceeds(getDocs(mine));
    await assertFails(
      getDocs(query(collection(db("bob"), "builds"), where("ownerId", "==", "alice"))),
    );
    await assertFails(getDocs(collection(db("alice"), "builds")));
  });
});

describe("creating builds", () => {
  it("allows a well-formed private build owned by the writer", async () => {
    await assertSucceeds(setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1")));
  });

  it("requires sign-in", async () => {
    await assertFails(setDoc(doc(db(null), "builds/new-1"), build("alice", "new-1")));
  });

  it("blocks creating a build owned by someone else", async () => {
    await assertFails(setDoc(doc(db("alice"), "builds/new-1"), build("bob", "new-1")));
  });

  it("only allows private visibility", async () => {
    await assertFails(
      setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { visibility: "public" })),
    );
  });

  it("requires the id field to match the document id", async () => {
    await assertFails(setDoc(doc(db("alice"), "builds/new-1"), build("alice", "other")));
  });

  it("rejects extra and missing fields", async () => {
    await assertFails(
      setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { isAdmin: true })),
    );
    const missing: Record<string, unknown> = build("alice", "new-1");
    delete missing.validation;
    await assertFails(setDoc(doc(db("alice"), "builds/new-1"), missing));
  });

  it("requires server timestamps, not client-chosen times", async () => {
    const fake = Timestamp.fromMillis(0);
    await assertFails(
      setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { createdAt: fake })),
    );
    await assertFails(
      setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { updatedAt: fake })),
    );
  });

  it("validates the name", async () => {
    for (const name of ["", "   ", "x".repeat(81), 42]) {
      await assertFails(
        setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { name })),
      );
    }
  });

  it("validates configuration shape and size", async () => {
    const config = build("alice", "x").configuration;
    const bad = [
      { ...config, orokinReactor: "yes" },
      { ...config, extra: 1 },
      { ...config, slots: Array.from({ length: 33 }, () => ({})) },
      "not-a-map",
    ];
    for (const configuration of bad) {
      await assertFails(
        setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { configuration })),
      );
    }
  });

  it("validates the validation summary", async () => {
    for (const validation of [
      { valid: "true", errorCount: 0, warningCount: 0 },
      { valid: true, errorCount: -1, warningCount: 0 },
      { valid: true, errorCount: 0 },
    ]) {
      await assertFails(
        setDoc(doc(db("alice"), "builds/new-1"), build("alice", "new-1", { validation })),
      );
    }
  });
});

describe("updating builds", () => {
  const edit = { name: "Edited", updatedAt: serverTimestamp() };

  it("lets the owner edit their build", async () => {
    await assertSucceeds(updateDoc(doc(db("alice"), "builds/alice-build"), edit));
  });

  it("blocks other users", async () => {
    await assertFails(updateDoc(doc(db("bob"), "builds/alice-build"), edit));
  });

  it("blocks changing owner, id, Warframe, created time or visibility", async () => {
    const ref = doc(db("alice"), "builds/alice-build");
    await assertFails(updateDoc(ref, { ...edit, ownerId: "bob" }));
    await assertFails(updateDoc(ref, { ...edit, id: "other" }));
    await assertFails(updateDoc(ref, { ...edit, warframeId: "frost" }));
    await assertFails(updateDoc(ref, { ...edit, createdAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { ...edit, visibility: "public" }));
  });

  it("keeps the source of a copied build", async () => {
    const ref = doc(db("alice"), "builds/copy");
    await assertFails(setDoc(ref, build("alice", "copy", { basedOn: 7 })));
    await assertSucceeds(setDoc(ref, build("alice", "copy", { basedOn: "shared-1" })));
    await assertSucceeds(updateDoc(ref, edit));
    await assertFails(updateDoc(ref, { ...edit, basedOn: "shared-2" }));
    await assertFails(updateDoc(doc(db("alice"), "builds/alice-build"), { ...edit, basedOn: "x" }));
  });

  it("keeps whether a copy was remixed, only with its source", async () => {
    const ref = doc(db("alice"), "builds/remix");
    await assertFails(setDoc(ref, build("alice", "remix", { remix: true })));
    await assertFails(setDoc(ref, build("alice", "remix", { basedOn: "shared-1", remix: false })));
    await assertSucceeds(
      setDoc(ref, build("alice", "remix", { basedOn: "shared-1", remix: true })),
    );
    await assertSucceeds(updateDoc(ref, edit));
    await assertFails(updateDoc(ref, { ...edit, remix: deleteField() }));
    const copy = doc(db("alice"), "builds/copy");
    await assertSucceeds(setDoc(copy, build("alice", "copy", { basedOn: "shared-1" })));
    await assertFails(updateDoc(copy, { ...edit, remix: true }));
  });

  it("requires a fresh server timestamp", async () => {
    await assertFails(updateDoc(doc(db("alice"), "builds/alice-build"), { name: "No timestamp" }));
  });
});

describe("weapon builds", () => {
  /** A weapon build: `kind` and `itemId` instead of `warframeId`, and no shards. */
  function weaponBuild(owner: string, id: string, overrides: Record<string, unknown> = {}) {
    const rest: Record<string, unknown> = { ...build(owner, id) };
    delete rest.warframeId;
    return { ...rest, name: "Crit Soma", kind: "primary", itemId: "soma-prime", ...overrides };
  }
  const edit = { name: "Edited", updatedAt: serverTimestamp() };

  it("saves a well-formed weapon build", async () => {
    const ref = doc(db("alice"), "builds/soma");
    await assertSucceeds(setDoc(ref, weaponBuild("alice", "soma")));
    await assertSucceeds(updateDoc(ref, edit));
    await assertSucceeds(getDoc(ref));
  });

  it("refuses unknown kinds, a Warframe id alongside and shards", async () => {
    const ref = doc(db("alice"), "builds/soma");
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { kind: "archgun" })));
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { kind: "warframe" })));
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { itemId: "" })));
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { warframeId: "saryn-prime" })));
    const noItem: Record<string, unknown> = weaponBuild("alice", "soma");
    delete noItem.itemId;
    await assertFails(setDoc(ref, noItem));
    const shards = [{ slotId: "shard-1", shardId: "crimson" }];
    const config = { orokinReactor: false, slots: [], shards, arcanes: [] };
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { configuration: config })));
  });

  it("credits the shared build a copy or remix came from", async () => {
    const ref = doc(db("alice"), "builds/soma");
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { remix: true })));
    await assertFails(setDoc(ref, weaponBuild("alice", "soma", { basedOn: 7 })));
    await assertSucceeds(
      setDoc(ref, weaponBuild("alice", "soma", { basedOn: "shared-1", remix: true })),
    );
    await assertFails(updateDoc(ref, { ...edit, basedOn: "shared-2" }));
    await assertFails(updateDoc(ref, { ...edit, remix: deleteField() }));
  });

  it("saves a Riven with a weapon build, but not with a Warframe build", async () => {
    const riven = {
      polarity: "madurai",
      rank: 8,
      drain: 18,
      stats: [
        { statId: "criticalChance", value: 180 },
        { statId: "multishot", value: 100 },
      ],
    };
    const withRiven = (r: unknown) => ({
      orokinReactor: false,
      slots: [{ slotId: "mod-1", modId: "riven", rank: 8 }],
      shards: [],
      arcanes: [],
      riven: r,
    });
    const ref = doc(db("alice"), "builds/soma");
    await assertSucceeds(
      setDoc(ref, weaponBuild("alice", "soma", { configuration: withRiven(riven) })),
    );
    for (const bad of [
      { ...riven, polarity: "zenurik" },
      { ...riven, rank: 9 },
      { ...riven, drain: 2.5 },
      { ...riven, stats: [] },
      { ...riven, stats: Array.from({ length: 5 }, () => riven.stats[0]) },
      { ...riven, owner: "bob" },
      "riven",
    ]) {
      await assertFails(
        setDoc(ref, weaponBuild("alice", "soma", { configuration: withRiven(bad) })),
      );
    }
    await assertFails(
      setDoc(doc(db("alice"), "builds/frost"), {
        ...build("alice", "frost"),
        configuration: withRiven(riven),
      }),
    );
  });

  it("keeps the kind and weapon, and never turns a build into another kind", async () => {
    const ref = doc(db("alice"), "builds/soma");
    await assertSucceeds(setDoc(ref, weaponBuild("alice", "soma")));
    await assertFails(updateDoc(ref, { ...edit, itemId: "braton" }));
    await assertFails(updateDoc(ref, { ...edit, kind: "secondary" }));
    await assertFails(
      updateDoc(ref, { ...edit, kind: deleteField(), itemId: deleteField(), warframeId: "frost" }),
    );
    await assertFails(
      updateDoc(doc(db("alice"), "builds/alice-build"), {
        ...edit,
        warframeId: deleteField(),
        kind: "primary",
        itemId: "soma-prime",
      }),
    );
  });
});

describe("companion builds", () => {
  function companionBuild(owner: string, id: string, overrides: Record<string, unknown> = {}) {
    const rest: Record<string, unknown> = { ...build(owner, id) };
    delete rest.warframeId;
    return {
      ...rest,
      name: "Loot Helios",
      kind: "companion",
      itemId: "helios-prime",
      ...overrides,
    };
  }
  const config = (extra: Record<string, unknown>) => ({
    orokinReactor: true,
    slots: [{ slotId: "mod-1", modId: "vacuum", rank: 5 }],
    shards: [],
    arcanes: [],
    ...extra,
  });

  it("saves a companion build and keeps it a companion build", async () => {
    const ref = doc(db("alice"), "builds/helios");
    await assertSucceeds(setDoc(ref, companionBuild("alice", "helios")));
    await assertSucceeds(updateDoc(ref, { name: "Edited", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { kind: "primary", updatedAt: serverTimestamp() }));
  });

  it("refuses arcanes, a Riven and credit to a shared build", async () => {
    const ref = doc(db("alice"), "builds/helios");
    const arcanes = [{ slotId: "arcane-1", arcaneId: "primary-merciless", rank: 5 }];
    await assertFails(
      setDoc(ref, companionBuild("alice", "helios", { configuration: config({ arcanes }) })),
    );
    const riven = {
      polarity: "madurai",
      rank: 8,
      drain: 18,
      stats: [{ statId: "damage", value: 100 }],
    };
    await assertFails(
      setDoc(ref, companionBuild("alice", "helios", { configuration: config({ riven }) })),
    );
    await assertFails(setDoc(ref, companionBuild("alice", "helios", { basedOn: "shared-1" })));
  });

  it("saves a Necramech build like an Archwing's: no arcanes, Riven, parts or credit", async () => {
    const necramech = (overrides: Record<string, unknown> = {}) =>
      companionBuild("alice", "mech", {
        name: "Tanky Voidrig",
        kind: "necramech",
        itemId: "voidrig",
        ...overrides,
      });
    const ref = doc(db("alice"), "builds/mech");
    await assertSucceeds(setDoc(ref, necramech()));
    await assertFails(updateDoc(ref, { kind: "archwing", updatedAt: serverTimestamp() }));
    const arcanes = [{ slotId: "arcane-1", arcaneId: "arcane-grace", rank: 5 }];
    await assertFails(setDoc(ref, necramech({ configuration: config({ arcanes }) })));
    await assertFails(
      setDoc(ref, necramech({ configuration: config({ modular: { gilded: false } }) })),
    );
    await assertFails(setDoc(ref, necramech({ basedOn: "shared-1" })));
  });

  it("saves a K-Drive build like an Archwing's: no arcanes, Riven, parts or credit", async () => {
    const kdrive = (overrides: Record<string, unknown> = {}) =>
      companionBuild("alice", "board", {
        name: "Fast Bad Baby",
        kind: "k-drive",
        itemId: "bad-baby",
        ...overrides,
      });
    const ref = doc(db("alice"), "builds/board");
    await assertSucceeds(setDoc(ref, kdrive()));
    await assertFails(updateDoc(ref, { kind: "archwing", updatedAt: serverTimestamp() }));
    const arcanes = [{ slotId: "arcane-1", arcaneId: "arcane-grace", rank: 5 }];
    await assertFails(setDoc(ref, kdrive({ configuration: config({ arcanes }) })));
    await assertFails(
      setDoc(ref, kdrive({ configuration: config({ weaponParts: { gilded: false, grip: "a" } }) })),
    );
    await assertFails(setDoc(ref, kdrive({ basedOn: "shared-1" })));
    await assertFails(setDoc(ref, kdrive({ kind: "kdrive" })));
  });

  it("saves an Amp build with its parts, Focus school and arcanes, but no Riven or credit", async () => {
    const amp = { scaffold: "shraksun-scaffold", brace: "certus-brace", focusSchool: "madurai" };
    const arcanes = [
      { slotId: "amp-1", arcaneId: "virtuos-strike", rank: 3 },
      { slotId: "amp-2", arcaneId: "virtuos-shadow", rank: 3 },
      { slotId: "operator-1", arcaneId: "magus-elevate", rank: 5 },
      { slotId: "operator-2", arcaneId: "magus-vigor", rank: 5 },
    ];
    const ampBuild = (overrides: Record<string, unknown> = {}) =>
      companionBuild("alice", "amp", {
        name: "Eidolon Amp",
        kind: "amp",
        itemId: "raplak-prism",
        configuration: config({ arcanes, amp }),
        ...overrides,
      });
    const ref = doc(db("alice"), "builds/amp");
    await assertSucceeds(setDoc(ref, ampBuild()));
    await assertSucceeds(
      setDoc(
        doc(db("alice"), "builds/amp-2"),
        ampBuild({ id: "amp-2", configuration: config({ amp: { ...amp, focusSchool: null } }) }),
      ),
    );
    await assertFails(updateDoc(ref, { itemId: "shwaak-prism", updatedAt: serverTimestamp() }));
    // A new document each time, so each refusal is about the field, not overwriting.
    const create = (overrides: Record<string, unknown>) =>
      setDoc(doc(db("alice"), "builds/amp-x"), ampBuild({ id: "amp-x", ...overrides }));
    // Malformed parts, an Amp on another kind of build, a Riven, credit.
    await assertFails(create({ configuration: config({ amp: { scaffold: "a" } }) }));
    await assertFails(create({ configuration: config({ amp: { ...amp, extra: true } }) }));
    await assertFails(create({ kind: "archwing", configuration: config({ amp }) }));
    await assertFails(
      setDoc(
        doc(db("alice"), "builds/wf-amp"),
        build("alice", "wf-amp", { configuration: config({ amp }) }),
      ),
    );
    const riven = { polarity: "madurai", rank: 8, drain: 18, stats: [{ statId: "x", value: 1 }] };
    await assertFails(create({ configuration: config({ amp, riven }) }));
    await assertFails(create({ basedOn: "shared-1" }));
    // The same document is fine without them.
    await assertSucceeds(create({}));
  });

  it("saves a Railjack build with its components and armaments, but no arcanes, Riven or credit", async () => {
    const component = (componentId: string, values: number[]) => ({ componentId, values });
    const railjack = {
      components: {
        shieldArray: component("lavan-shield-array-mk-3", [1800, 0.2, 2]),
        engines: component("vidar-engines-mk-3", [55, 0.15]),
        plating: component("zetki-plating-mk-3", [4500, 2800]),
        reactor: component("sigma-reactor-mk-3", [0.15, 0.15, 0.15]),
      },
      armaments: { pilot: "zetki-carcinnox-mk-iv", gunner: null, ordnance: "tycho-seeker-mk-iii" },
    };
    const slots = [{ slotId: "mod-2", modId: "hyperstrike", rank: 5 }];
    const railjackBuild = (overrides: Record<string, unknown> = {}) =>
      companionBuild("alice", "rj", {
        name: "Turret boat",
        kind: "railjack",
        itemId: "railjack",
        configuration: config({ slots, railjack }),
        ...overrides,
      });
    const ref = doc(db("alice"), "builds/rj");
    await assertSucceeds(setDoc(ref, railjackBuild()));
    await assertFails(updateDoc(ref, { kind: "archwing", updatedAt: serverTimestamp() }));
    // A new document each time, so each refusal is about the field, not overwriting.
    const create = (overrides: Record<string, unknown>) =>
      setDoc(doc(db("alice"), "builds/rj-x"), railjackBuild({ id: "rj-x", ...overrides }));
    const { shieldArray, engines, plating } = railjack.components;
    const threeParts = { shieldArray, engines, plating };
    // A missing component, too many stats, an odd armament slot, a Railjack on another kind of
    // build, arcanes, a Riven, credit.
    await assertFails(
      create({ configuration: config({ railjack: { ...railjack, components: threeParts } }) }),
    );
    await assertFails(
      create({
        configuration: config({
          railjack: {
            ...railjack,
            components: { ...railjack.components, plating: component("x", [1, 2, 3, 4]) },
          },
        }),
      }),
    );
    await assertFails(
      create({
        configuration: config({
          railjack: { ...railjack, armaments: { ...railjack.armaments, artillery: "tunguska" } },
        }),
      }),
    );
    await assertFails(create({ kind: "archwing", configuration: config({ railjack }) }));
    await assertFails(
      setDoc(
        doc(db("alice"), "builds/wf-rj"),
        build("alice", "wf-rj", { configuration: config({ railjack }) }),
      ),
    );
    const arcanes = [{ slotId: "arcane-1", arcaneId: "arcane-grace", rank: 5 }];
    await assertFails(create({ configuration: config({ railjack, arcanes }) }));
    const riven = { polarity: "madurai", rank: 8, drain: 18, stats: [{ statId: "x", value: 1 }] };
    await assertFails(create({ configuration: config({ railjack, riven }) }));
    await assertFails(create({ basedOn: "shared-1" }));
    // The same document is fine without them.
    await assertSucceeds(create({}));
  });

  it("saves a MOA's parts and gilding, and refuses malformed ones", async () => {
    const ref = doc(db("alice"), "builds/moa");
    const modular = {
      gilded: true,
      core: "lehan-core",
      gyro: "atheca-gyro",
      bracket: "tian-bracket",
    };
    const moa = (m: unknown) =>
      companionBuild("alice", "moa", { itemId: "para-moa", configuration: config({ modular: m }) });
    await assertSucceeds(setDoc(ref, moa(modular)));
    await assertSucceeds(
      updateDoc(ref, {
        "configuration.modular.gilded": false,
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(setDoc(ref, moa({ core: "lehan-core" })));
    await assertFails(setDoc(ref, moa({ ...modular, gilded: "yes" })));
    await assertFails(setDoc(ref, moa({ ...modular, model: "para-moa" })));
    await assertFails(setDoc(ref, moa({ ...modular, core: "x".repeat(129) })));
  });

  it("keeps parts off Warframe and weapon builds", async () => {
    const modular = { gilded: true, core: "lehan-core" };
    const frame = build("alice", "frame");
    await assertFails(
      setDoc(doc(db("alice"), "builds/frame"), {
        ...frame,
        configuration: { ...frame.configuration, modular },
      }),
    );
    const rest: Record<string, unknown> = { ...build("alice", "soma") };
    delete rest.warframeId;
    await assertFails(
      setDoc(doc(db("alice"), "builds/soma"), {
        ...rest,
        kind: "primary",
        itemId: "soma-prime",
        configuration: { ...frame.configuration, modular },
      }),
    );
  });

  it("saves a Kitgun's or Zaw's parts on weapon builds only, and refuses malformed ones", async () => {
    const ref = doc(db("alice"), "builds/zaw");
    const weaponParts = { gilded: true, grip: "korb", link: "jai" };
    const frame = build("alice", "zaw");
    const zaw = (parts: unknown, kind = "melee") => {
      const rest: Record<string, unknown> = { ...frame };
      delete rest.warframeId;
      return {
        ...rest,
        kind,
        itemId: "balla-dagger",
        configuration: { ...frame.configuration, weaponParts: parts },
      };
    };
    await assertSucceeds(setDoc(ref, zaw(weaponParts)));
    await assertSucceeds(
      setDoc(doc(db("alice"), "builds/kitgun"), {
        ...zaw({ gilded: false, grip: "ramble", loader: "arcroid" }, "secondary"),
        id: "kitgun",
      }),
    );
    await assertSucceeds(
      updateDoc(ref, { "configuration.weaponParts.gilded": true, updatedAt: serverTimestamp() }),
    );
    await assertFails(setDoc(ref, zaw({ gilded: true })));
    await assertFails(setDoc(ref, zaw({ ...weaponParts, gilded: "yes" })));
    await assertFails(setDoc(ref, zaw({ ...weaponParts, strike: "balla" })));
    await assertFails(setDoc(ref, zaw({ ...weaponParts, link: "x".repeat(129) })));
    await assertFails(setDoc(ref, zaw(weaponParts, "companion")));
    await assertFails(setDoc(ref, zaw(weaponParts, "arch-melee")));
    await assertFails(
      setDoc(doc(db("alice"), "builds/frame"), {
        ...frame,
        configuration: { ...frame.configuration, weaponParts },
      }),
    );
  });
});

describe("deleting builds", () => {
  it("lets the owner delete", async () => {
    await assertSucceeds(deleteDoc(doc(db("alice"), "builds/alice-build")));
  });

  it("blocks other users and signed-out users", async () => {
    await assertFails(deleteDoc(doc(db("bob"), "builds/alice-build")));
    await assertFails(deleteDoc(doc(db(null), "builds/alice-build")));
  });
});

describe("other collections", () => {
  it("lets a user read only their own user record, and nobody write it", async () => {
    await assertSucceeds(getDoc(doc(db("alice"), "users/alice")));
    await assertFails(getDoc(doc(db("bob"), "users/alice")));
    await assertFails(setDoc(doc(db("alice"), "users/alice"), { role: "admin" }));
  });

  it("keeps the game-data pointer public-read, never client-written", async () => {
    await assertSucceeds(getDoc(doc(db(null), "system/gameDataCurrent")));
    await assertFails(setDoc(doc(db("alice"), "system/gameDataCurrent"), { currentVersion: "x" }));
  });

  it("hides verification codes, even from the account they're for", async () => {
    await assertFails(getDoc(doc(db("alice"), "emailCodes/alice")));
    await assertFails(setDoc(doc(db("alice"), "emailCodes/alice"), { hash: "x" }));
    await assertFails(deleteDoc(doc(db("alice"), "emailCodes/alice")));
    await assertFails(getDoc(doc(db("alice"), "resetCodes/alice")));
    await assertFails(setDoc(doc(db("alice"), "resetCodes/alice"), { hash: "x" }));
  });

  it("denies unknown collections", async () => {
    await assertFails(getDoc(doc(db("alice"), "secrets/anything")));
    await assertFails(setDoc(doc(db("alice"), "secrets/anything"), { x: 1 }));
  });
});
