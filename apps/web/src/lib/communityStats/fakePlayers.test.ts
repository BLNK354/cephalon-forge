import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  arrangeMods,
  calculateBuild,
  createConfiguration,
  makeBuilds,
  setArcane,
  setShard,
  slotLayout,
  type MadeBuild,
} from "@cephalon-forge/build-engine";
import { manifest } from "@cephalon-forge/game-data";
import type { BuildConfiguration, BuildGoal } from "@cephalon-forge/shared";
import { engineCatalog } from "@/lib/engineCatalog";
import { runCommunityStats, type JobReport } from "./job";
import { readPlayerStats, type PlayerStatsReply } from "./read";

/*
 * Step 6 of docs/plans/community-learning.md: a few hundred made-up player builds, counted
 * by the real daily job in the Firestore emulator, then used by the build maker. Checks
 * that builds come out different per Warframe and that thin or untrusted data is ignored.
 *
 * Needs the emulator: `pnpm test:players`. Skipped by plain `pnpm test`.
 */

const PROJECT = "demo-fake-players";
const HOST = process.env.FIRESTORE_EMULATOR_HOST;

/** Same numbers every run. */
function random(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
}
const rand = random(42);
const shuffled = <T>(list: readonly T[]) =>
  [...list]
    .map((x) => ({ x, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .map((p) => p.x);

/** How a made-up group of players builds one Warframe for one goal. */
interface Taste {
  warframeId: string;
  goal: BuildGoal;
  builds: number;
  authors: number;
  /** In every build. */
  core: string[];
  /** A few of these in each build. */
  extra: string[];
  arcanes: string[];
  shards: { shardId: string; effectId: string; count: number }[];
}

const TASTES: Taste[] = [
  // Saryn players push Range and Strength, with her Contagion Cloud augment.
  {
    warframeId: "saryn-prime",
    goal: "nuke",
    builds: 120,
    authors: 40,
    core: ["contagion-cloud", "stretch", "augur-reach", "intensify"],
    extra: ["primed-continuity", "streamline", "flow", "cunning-drift", "umbral-intensify"],
    arcanes: ["arcane-energize", "molt-vigor"],
    shards: [{ shardId: "crimson-archon-shard", effectId: "ability-strength", count: 3 }],
  },
  // Mesa players give up Range for Strength and Duration, with Ballistic Bullseye.
  {
    warframeId: "mesa-prime",
    goal: "nuke",
    builds: 120,
    authors: 40,
    core: ["ballistic-bullseye", "blind-rage", "intensify", "narrow-minded", "streamline"],
    extra: ["fleeting-expertise", "transient-fortitude", "primed-flow", "umbral-intensify"],
    arcanes: ["molt-augmented", "arcane-energize"],
    shards: [{ shardId: "azure-archon-shard", effectId: "health", count: 2 }],
  },
  // Too few for the build maker to use.
  {
    warframeId: "nidus-prime",
    goal: "nuke",
    builds: 12,
    authors: 6,
    core: ["larva-burst", "blind-rage", "stretch"],
    extra: ["intensify", "flow", "streamline"],
    arcanes: ["arcane-energize"],
    shards: [],
  },
];

const valid = (warframeId: string, configuration: BuildConfiguration) =>
  calculateBuild({ warframeId, gameDataVersion: manifest.version, configuration }, engineCatalog)
    .valid;

/** A build like a player in this group would make: Forma'd to fit, like real ones. */
function fakeConfiguration(taste: Taste): BuildConfiguration {
  const warframe = engineCatalog.warframes.get(taste.warframeId)!;
  let c = createConfiguration(warframe);
  const ids = [...taste.core, ...shuffled(taste.extra).slice(0, 2 + Math.floor(rand() * 2))];
  // Players Forma what they need; drop extras until it fits, as a player would.
  for (let n = ids.length; n >= taste.core.length; n--) {
    const picks = ids.slice(0, n).map((id) => {
      const mod = engineCatalog.mods.get(id)!;
      return { mod, rank: mod.maxRank, kind: "normal" as const, kept: false, locked: false };
    });
    const tried = { ...c, slots: arrangeMods(slotLayout(warframe), picks, 6) };
    if (valid(taste.warframeId, tried)) {
      c = tried;
      break;
    }
  }
  for (const [i, id] of taste.arcanes.entries()) {
    if (rand() < 0.85) c = setArcane(c, `arcane-${i + 1}`, id, 5);
  }
  let slot = 1;
  for (const s of taste.shards) {
    for (let n = 0; n < s.count; n++) {
      c = setShard(c, `shard-${slot++}`, { shardId: s.shardId, effectId: s.effectId });
    }
  }
  return c;
}

type Doc = Record<string, unknown>;

function fakeBuilds(): Doc[] {
  const docs: Doc[] = [];
  for (const taste of TASTES) {
    for (let i = 0; i < taste.builds; i++) {
      docs.push({
        warframeId: taste.warframeId,
        goal: taste.goal,
        authorId: `${taste.warframeId}-player-${i % taste.authors}`,
        // Most are liked; some aren't liked enough to count.
        likeCount: rand() < 0.15 ? Math.floor(rand() * 3) : 3 + Math.floor(rand() * 40),
        picked: rand() < 0.05,
        gameDataVersion: manifest.version,
        visibility: "public",
        configuration: fakeConfiguration(taste),
      });
    }
  }
  // One player floods Saryn with a build nobody else makes, and is blocked from publishing.
  // Another makes a private build. Neither may count.
  const flood = { ...TASTES[0]!, core: ["rage", "vitality", "steel-fiber"], extra: [] };
  for (let i = 0; i < 60; i++) {
    docs.push({
      ...docs[0],
      authorId: i < 40 ? "blocked-player" : `private-player-${i}`,
      likeCount: 50,
      visibility: i < 40 ? "public" : "private",
      configuration: fakeConfiguration(flood),
    });
  }
  return docs;
}

async function clearEmulator() {
  const res = await fetch(
    `http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  expect(res.ok).toBe(true);
}

async function writeAll(db: Firestore, docs: Doc[]) {
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    docs.slice(i, i + 400).forEach((d) => batch.set(db.collection("published").doc(), d));
    await batch.commit();
  }
}

const statValue = (warframeId: string, b: MadeBuild, stat: string) =>
  calculateBuild(
    { warframeId, gameDataVersion: manifest.version, configuration: b.configuration },
    engineCatalog,
  ).statLines.find((l) => l.statId === stat)?.value ?? 1;

describe.skipIf(!HOST)("learning from made-up player builds", () => {
  let app: App;
  let db: Firestore;
  let report: JobReport;
  const stats = new Map<string, PlayerStatsReply>();

  const make = (warframeId: string, players: boolean) =>
    makeBuilds(
      {
        warframeId,
        gameDataVersion: manifest.version,
        configuration: createConfiguration(engineCatalog.warframes.get(warframeId)!),
      },
      engineCatalog,
      "nuke",
      {
        maxForma: 4,
        shards: "standard",
        arcanes: true,
        players: players ? stats.get(warframeId)?.goals.nuke : undefined,
      },
    )[0]!;

  beforeAll(async () => {
    app = initializeApp({ projectId: PROJECT }, "fake-players");
    db = getFirestore(app);
    await clearEmulator();
    const docs = fakeBuilds();
    await writeAll(db, docs);
    await db.collection("publishBlocks").doc("blocked-player").set({ reason: "test" });
    report = await runCommunityStats(db);
    for (const t of TASTES) stats.set(t.warframeId, await readPlayerStats(db, t.warframeId));
  }, 120_000);

  afterAll(async () => {
    await clearEmulator();
    await deleteApp(app);
  });

  it("counts the public builds of players who may publish", () => {
    expect(report.read).toBe(252 + 40);
    expect(report.usable).toBe(252);
    expect(report.warframes).toBe(3);
    expect(report.ready).toBe(2);
    const saryn = stats.get("saryn-prime")!.goals.nuke!;
    expect(saryn.ready).toBe(true);
    expect(saryn.authors).toBeLessThanOrEqual(40);
    // The blocked player's flood isn't there.
    expect(saryn.mods.map((m) => m.id)).not.toContain("rage");
    expect(saryn.mods.find((m) => m.id === "contagion-cloud")?.share).toBe(1);
    expect(stats.get("nidus-prime")!.goals.nuke!.ready).toBe(false);
    expect(report.weapons).toBe(0);
  });

  it("gives builds shared before weapons their kind, once", async () => {
    // The made-up builds have no `kind`, like those shared before weapon builds.
    expect(report.kindsAdded).toBe(report.read);
    const sample = await db.collection("published").where("visibility", "==", "public").get();
    expect(sample.docs.every((d) => d.get("kind") === "warframe")).toBe(true);
    const again = await runCommunityStats(db);
    expect(again.kindsAdded).toBe(0);
    expect(again.usable).toBe(report.usable);
  });

  it("makes builds that differ by Warframe, like the players' do", () => {
    const saryn = make("saryn-prime", true);
    const mesa = make("mesa-prime", true);
    expect(saryn.learned && mesa.learned).toBe(true);
    expect(saryn.added).toContain("contagion-cloud");
    expect(mesa.added).toContain("ballistic-bullseye");
    expect(statValue("saryn-prime", saryn, "abilityRange")).toBeGreaterThan(
      statValue("mesa-prime", mesa, "abilityRange") + 0.5,
    );
    expect([...saryn.addedArcanes].sort()).toEqual(["arcane-energize", "molt-vigor"]);
    expect([...mesa.addedArcanes].sort()).toEqual(["arcane-energize", "molt-augmented"]);

    // Without player counts, both get much the same mods.
    const plain = (id: string) => new Set(make(id, false).added);
    const [a, b] = [plain("saryn-prime"), plain("mesa-prime")];
    const sameWithout = [...a].filter((id) => b.has(id)).length;
    const sameWith = saryn.added.filter((id) => mesa.added.includes(id)).length;
    expect(sameWith).toBeLessThan(sameWithout);
  });

  it("ignores counts that are too thin", () => {
    const nidus = make("nidus-prime", true);
    expect(nidus.learned).toBe(false);
    expect(nidus.configuration).toEqual(make("nidus-prime", false).configuration);
  });
});
