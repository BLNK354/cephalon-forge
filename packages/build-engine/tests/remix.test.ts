import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { BuildConfiguration, BuildGoal } from "@cephalon-forge/shared";
import {
  calculateBuild,
  createConfiguration,
  makeBuilds,
  remixBuild,
  scoreBuild,
  setArcane,
  type EngineCatalog,
  type RemixedBuild,
} from "../src";

// One entry per in-game mod, like the builder.
const standard = new Set(mods.filter((m) => m.sourceVariant === "standard").map((m) => m.name));
const pickable = mods.filter((m) => m.sourceVariant === "standard" || !standard.has(m.name));
const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(pickable.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};
const input = (configuration: BuildConfiguration) => ({
  warframeId: "saryn-prime",
  gameDataVersion: "v2",
  configuration,
});
const modsOf = (c: BuildConfiguration) => c.slots.flatMap((s) => (s.modId ? [s.modId] : []));

// Someone's Saryn tank build with three Umbral mods and 3 Forma.
const original = (() => {
  const made = makeBuilds(
    input(createConfiguration(catalog.warframes.get("saryn-prime")!)),
    catalog,
    "tank",
    {
      maxForma: 6,
      include: [
        "umbral-intensify",
        "umbral-vitality",
        "umbral-fiber",
        "primed-continuity",
        "primed-flow",
      ],
    },
  )[0]!;
  return setArcane(made.configuration, "arcane-1", "arcane-guardian", 5);
})();
const originalForma = calculateBuild(input(original), catalog).forma.total;

function checkRemix(
  r: RemixedBuild,
  goal: BuildGoal,
  maxForma: number,
  exclude: ReadonlySet<string> = new Set(),
) {
  const result = calculateBuild(input(r.configuration), catalog);
  expect(result.valid).toBe(true);
  expect(result.forma.total).toBeLessThanOrEqual(maxForma);
  expect(r.score).toBe(scoreBuild(result, goal).score);
  expect(r.after.score).toBe(r.score);
  for (const id of modsOf(r.configuration)) expect(exclude.has(id)).toBe(false);
  // Every difference is listed once.
  const before = new Set(modsOf(original));
  const after = new Set(modsOf(r.configuration));
  expect(
    r.changes
      .filter((c) => c.kind === "removed")
      .map((c) => c.modId)
      .sort(),
  ).toEqual([...before].filter((id) => !after.has(id)).sort());
  expect(
    r.changes
      .filter((c) => c.kind === "added")
      .map((c) => c.modId)
      .sort(),
  ).toEqual([...after].filter((id) => !before.has(id)).sort());
  // The original's arcane stays.
  expect(r.configuration.arcanes.find((a) => a.slotId === "arcane-1")?.arcaneId).toBe(
    "arcane-guardian",
  );
}

describe("remixes", () => {
  it("leaves a build alone when it already fits", () => {
    expect(originalForma).toBe(3);
    const [closest] = remixBuild(input(original), catalog, "tank", { maxForma: originalForma });
    expect(closest!.remixKind).toBe("closest");
    expect(closest!.changes).toEqual([]);
    expect(modsOf(closest!.configuration).sort()).toEqual(modsOf(original).sort());
    expect(closest!.after.score).toBe(closest!.before.score);
    checkRemix(closest!, "tank", originalForma);
  });

  it("replaces a missing mod, and says why", () => {
    const exclude = new Set(["primed-flow"]);
    const remixes = remixBuild(input(original), catalog, "tank", { maxForma: 3, exclude });
    for (const r of remixes) checkRemix(r, "tank", 3, exclude);
    const closest = remixes[0]!;
    const removed = closest.changes.find((c) => c.modId === "primed-flow");
    expect(removed).toMatchObject({ kind: "removed", reason: "missing" });
    const by = removed?.kind === "removed" ? removed.by : undefined;
    expect(by).toBeDefined();
    const added = closest.changes.find((c) => c.kind === "added" && c.modId === by);
    expect(added).toMatchObject({ replaces: "primed-flow" });
    // What a mod adds is the score with it minus the score without it.
    expect(added?.kind === "added" && added.points).toBeGreaterThanOrEqual(0);
    // Nothing else had to change.
    expect(closest.changes).toHaveLength(2);
  });

  it("fits a lower Forma limit, keeping most of the original", () => {
    const remixes = remixBuild(input(original), catalog, "tank", { maxForma: 1 });
    expect(remixes.length).toBeGreaterThan(0);
    for (const r of remixes) checkRemix(r, "tank", 1);
    const closest = remixes.find((r) => r.remixKind === "closest")!;
    const kept = modsOf(closest.configuration).filter((id) => modsOf(original).includes(id));
    expect(kept.length).toBeGreaterThanOrEqual(7);
    for (const c of closest.changes) if (c.kind === "removed") expect(c.reason).toBe("forma");
    expect(closest.before.forma).toBe(3);
    expect(closest.after.forma).toBeLessThanOrEqual(1);
    // "Fewer Forma" uses fewer than the others, or isn't shown.
    const fewer = remixes.find((r) => r.remixKind === "forma");
    if (fewer) expect(fewer.forma).toBeLessThan(closest.forma);
  });

  it("changes less when closest, and scores more when best for the goal", () => {
    const remixes = remixBuild(input(original), catalog, "nuke", { maxForma: 3 });
    for (const r of remixes) checkRemix(r, "nuke", 3);
    const closest = remixes.find((r) => r.remixKind === "closest")!;
    const goal = remixes.find((r) => r.remixKind === "goal")!;
    expect(closest.changes.length).toBeLessThan(goal.changes.length);
    expect(goal.score).toBeGreaterThan(closest.score);
    expect(closest.score).toBeGreaterThan(closest.before.score);
    for (const c of goal.changes) if (c.kind === "removed") expect(c.reason).toBe("goal");
  });

  it("knows no Warframe it isn't given", () => {
    expect(
      remixBuild({ ...input(original), warframeId: "nope" }, catalog, "tank", { maxForma: 3 }),
    ).toEqual([]);
  });
});
