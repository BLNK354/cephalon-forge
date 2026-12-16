import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  ARCANE_PICKS,
  arrangeMods,
  calculateBuild,
  createConfiguration,
  GOAL_RULES,
  makeBuilds,
  scoreBuild,
  setMod,
  setShard,
  slotLayout,
  type EngineCatalog,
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
type Goal = keyof typeof GOAL_RULES;
const input = (warframeId: string, configuration?: BuildConfiguration) => ({
  warframeId,
  gameDataVersion: "v2",
  configuration: configuration ?? createConfiguration(catalog.warframes.get(warframeId)!),
});
const mod = (id: string) => catalog.mods.get(id)!;

describe("build maker", () => {
  it.each(Object.keys(GOAL_RULES) as Goal[])(
    "makes working builds within the limit: %s",
    (goal) => {
      for (const [warframeId, maxForma] of [
        ["saryn-prime", 4],
        ["rhino-prime", 0],
        ["gauss-prime", 2],
      ] as const) {
        const made = makeBuilds(input(warframeId), catalog, goal, { maxForma });
        const emptyScore = scoreBuild(calculateBuild(input(warframeId), catalog), goal).score;
        expect(made.length).toBeGreaterThan(0);
        for (const b of made) {
          const result = calculateBuild(input(warframeId, b.configuration), catalog);
          expect(result.errors).toEqual([]);
          expect(result.forma.total).toBe(b.forma);
          expect(b.forma).toBeLessThanOrEqual(maxForma);
          expect(result.capacity.remaining).toBe(b.capacityLeft);
          expect(scoreBuild(result, goal).score).toBe(b.score);
          // Better than nothing equipped.
          expect(b.score).toBeGreaterThan(emptyScore);
        }
        const scores = made.map((b) => b.score);
        expect(scores).toEqual([...scores].sort((a, b) => b - a));
      }
    },
  );

  it("makes the same builds every time", () => {
    const a = makeBuilds(input("saryn-prime"), catalog, "nuke", { maxForma: 4 });
    const b = makeBuilds(input("saryn-prime"), catalog, "nuke", { maxForma: 4 });
    expect(a).toEqual(b);
  });

  it("adds Archon Shards and the goal's arcanes when asked, keeping the player's own", () => {
    const plain = makeBuilds(input("saryn-prime"), catalog, "nuke", { maxForma: 4 })[0]!;
    expect(plain.configuration.shards).toEqual([]);
    expect(plain.configuration.arcanes).toEqual([]);

    let c = createConfiguration(catalog.warframes.get("saryn-prime")!);
    c = setShard(c, "shard-2", { shardId: "azure-archon-shard", effectId: "health" });
    const made = makeBuilds(input("saryn-prime", c), catalog, "nuke", {
      maxForma: 4,
      shards: "standard",
      arcanes: true,
    });
    for (const b of made) {
      const result = calculateBuild(input("saryn-prime", b.configuration), catalog);
      expect(result.errors).toEqual([]);
      expect(scoreBuild(result, "nuke").score).toBe(b.score);
      expect(b.score).toBeGreaterThan(plain.score);
      const shards = b.configuration.shards;
      expect(shards).toHaveLength(5);
      expect(shards.find((s) => s.slotId === "shard-2")?.configuration).toBe("health");
      expect(b.addedShards).toHaveLength(4);
      expect(shards.some((s) => catalog.shards.get(s.shardId ?? "")?.tauforged)).toBe(false);
      // Nuke wants strength most, so the shards go there.
      expect(b.addedShards[0]).toEqual({
        shardId: "crimson-archon-shard",
        effectId: "ability-strength",
      });
      expect(b.addedArcanes).toEqual(ARCANE_PICKS.nuke.map((p) => p.id));
      expect(b.configuration.arcanes.map((a) => a.arcaneId)).toEqual(b.addedArcanes);
    }
    const tauforged = makeBuilds(input("saryn-prime"), catalog, "nuke", {
      maxForma: 4,
      shards: "tauforged",
    })[0]!;
    expect(tauforged.addedShards.every((s) => catalog.shards.get(s.shardId)?.tauforged)).toBe(true);
    for (const pick of Object.values(ARCANE_PICKS).flat()) {
      expect(catalog.arcanes.has(pick.id), pick.id).toBe(true);
    }
  });

  it("fills slots the score has no use for, without lowering the score", () => {
    for (const warframeId of ["uriel", "rhino-prime"]) {
      const exclude = new Set(["intensify", "transient-fortitude", "blind-rage"]);
      for (const b of makeBuilds(input(warframeId), catalog, "nuke", { maxForma: 4, exclude })) {
        expect(b.configuration.slots.filter((s) => !s.modId)).toEqual([]);
      }
    }
  });

  it("keeps the player's mods and leaves out the ones they don't have", () => {
    let c = createConfiguration(catalog.warframes.get("saryn-prime")!);
    c = setMod(c, "mod-3", "vitality", 3);
    c = setMod(c, "exilus", "handspring", 2);
    const made = makeBuilds(input("saryn-prime", c), catalog, "nuke", {
      maxForma: 2,
      keepMods: true,
      exclude: new Set(["blind-rage", "stretch"]),
    });
    for (const b of made) {
      const slots = b.configuration.slots;
      expect(slots.find((s) => s.modId === "vitality")?.rank).toBe(3);
      expect(slots.find((s) => s.slotId === "exilus")?.modId).toBe("handspring");
      expect(slots.map((s) => s.modId)).not.toContain("blind-rage");
      expect(slots.map((s) => s.modId)).not.toContain("stretch");
      expect(b.added).not.toContain("vitality");
    }
  });

  it("always has the mods asked for, at max rank", () => {
    const made = makeBuilds(input("saryn-prime"), catalog, "nuke", {
      maxForma: 4,
      include: ["vitality", "handspring", "no-such-mod"],
    });
    expect(made.length).toBeGreaterThan(0);
    for (const b of made) {
      const slots = b.configuration.slots;
      expect(slots.find((s) => s.modId === "vitality")?.rank).toBe(10);
      expect(slots.find((s) => s.slotId === "exilus")?.modId).toBe("handspring");
      expect(b.added).toContain("vitality");
    }
  });

  it("never picks an aura that costs you something the score can't see", () => {
    for (const goal of Object.keys(GOAL_RULES) as Goal[]) {
      for (const b of makeBuilds(input("volt-prime"), catalog, goal, { maxForma: 4 })) {
        expect(b.configuration.slots.map((s) => s.modId)).not.toContain("power-donation");
      }
    }
  });

  it("does no worse with more Forma allowed", () => {
    for (const goal of ["nuke", "tank", "ability-spam"] as Goal[]) {
      const none = makeBuilds(input("excalibur"), catalog, goal, { maxForma: 0 })[0]!;
      const some = makeBuilds(input("excalibur"), catalog, goal, { maxForma: 6 })[0]!;
      expect(some.score).toBeGreaterThanOrEqual(none.score);
    }
  });
});

describe("arranging mods", () => {
  const layout = slotLayout(catalog.warframes.get("excalibur")!);
  const pick = (id: string, kind: "aura" | "exilus" | "normal" = "normal") => ({
    mod: mod(id),
    rank: mod(id).maxRank,
    kind,
    kept: false,
    locked: false,
  });

  it("puts mods on slots of their polarity first", () => {
    const madurai = layout.find((s) => s.kind === "normal" && s.defaultPolarity === "madurai");
    expect(madurai).toBeDefined();
    const slots = arrangeMods(layout, [pick("streamline"), pick("intensify")], 0);
    expect(slots.find((s) => s.slotId === madurai!.slotId)?.modId).toBe("intensify");
    expect(slots.some((s) => s.polarityOverride)).toBe(false);
  });

  it("spends Forma where it saves the most capacity", () => {
    const picks = [pick("continuity"), pick("flow"), pick("vitality"), pick("redirection")];
    const none = arrangeMods(layout, picks, 0);
    const one = arrangeMods(layout, picks, 1);
    const cost = (slots: typeof none) => {
      const c = { ...createConfiguration(catalog.warframes.get("excalibur")!), slots };
      return calculateBuild(input("excalibur", c), catalog).capacity.used;
    };
    expect(one.filter((s) => s.polarityOverride)).toHaveLength(1);
    expect(cost(one)).toBeLessThan(cost(none));
  });
});
