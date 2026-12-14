import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateBuild,
  createConfiguration,
  GOAL_RULES,
  modFamily,
  scoreBuild,
  setMod,
  suggestMods,
  type EngineCatalog,
} from "../src";

// One entry per in-game mod, like the builder: Intensify once, but Primed Flow as well.
const standard = new Set(mods.filter((m) => m.sourceVariant === "standard").map((m) => m.name));
const pickable = mods.filter((m) => m.sourceVariant === "standard" || !standard.has(m.name));
const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(pickable.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};
type Goal = keyof typeof GOAL_RULES;
const empty = createConfiguration(catalog.warframes.get("saryn-prime")!);
const input = (configuration: BuildConfiguration) => ({
  warframeId: "saryn-prime",
  gameDataVersion: "v2",
  configuration,
});
const equip = (c: BuildConfiguration, slotId: string, id: string, rank?: number) =>
  setMod(c, slotId, id, rank ?? catalog.mods.get(id)!.maxRank);
const suggest = (c: BuildConfiguration, goal: Goal, options = {}) =>
  suggestMods(input(c), catalog, goal, options);

describe("mod suggestions", () => {
  it.each(Object.keys(GOAL_RULES) as Goal[])(
    "only suggests changes that work and add what they promise: %s",
    (goal) => {
      let c = empty;
      // Follow the first suggestion until there are none.
      for (let step = 0; step < 30; step++) {
        const before = scoreBuild(calculateBuild(input(c), catalog), goal).score;
        const { suggestions } = suggest(c, goal);
        for (const s of suggestions) {
          const result = calculateBuild(input(setMod(c, s.slotId, s.modId, s.rank)), catalog);
          expect(result.errors).toEqual([]);
          expect(scoreBuild(result, goal).score - before).toBe(s.gain);
          expect(result.capacity.remaining).toBe(s.capacityLeft);
          expect(s.gain).toBeGreaterThan(0);
        }
        const gains = suggestions.map((s) => s.gain);
        expect(gains).toEqual([...gains].sort((a, b) => b - a));
        const families = suggestions.map((s) => modFamily(catalog.mods.get(s.modId)!));
        expect(new Set(families).size).toBe(families.length);
        const first = suggestions[0];
        if (!first) {
          expect(step).toBeGreaterThan(3);
          return;
        }
        c = setMod(c, first.slotId, first.modId, first.rank);
      }
      throw new Error("Suggestions never ran out.");
    },
  );

  it("skips mods the player doesn't have, and offers the next one of the family", () => {
    const first = suggest(empty, "tank").suggestions[0]!;
    expect(first.modId).toBe("primed-redirection");
    const without = suggest(empty, "tank", { exclude: new Set([first.modId]), limit: 20 });
    const ids = without.suggestions.map((s) => s.modId);
    expect(ids).not.toContain("primed-redirection");
    expect(ids).toContain("redirection");
  });

  it("offers to rank up an equipped mod", () => {
    const c = equip(empty, "mod-1", "streamline", 0);
    const s = suggest(c, "ability-spam", { limit: 50 }).suggestions.find(
      (x) => modFamily(catalog.mods.get(x.modId)!) === "streamline",
    );
    expect(s).toMatchObject({ slotId: "mod-1" });
    const own = suggest(c, "ability-spam", {
      exclude: new Set(["primed-streamline"]),
      limit: 50,
    }).suggestions.find((x) => x.modId === "streamline");
    expect(own).toMatchObject({ kind: "rank", slotId: "mod-1", rank: 5, replacesId: null });
  });

  it("never replaces a mod whose effects the score can't see", () => {
    const filler = ["adaptation", "vitality", "steel-fiber", "redirection"];
    let c = empty;
    filler.forEach((id, i) => (c = equip(c, `mod-${i + 1}`, id, 0)));
    for (let i = 5; i <= 8; i++) {
      const id = ["rolling-guard", "flow", "rush", "quick-thinking"][i - 5]!;
      c = equip(c, `mod-${i}`, id, 0);
    }
    const { suggestions } = suggest(c, "nuke", { limit: 50 });
    const swaps = suggestions.filter((s) => s.kind === "swap");
    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps.map((s) => s.replacesId)).not.toContain("adaptation");
    expect(swaps.map((s) => s.replacesId)).not.toContain("rolling-guard");
  });

  it("names a better mod that needs more capacity", () => {
    let c: BuildConfiguration = { ...empty, orokinReactor: false };
    c = equip(equip(c, "mod-1", "adaptation"), "mod-2", "rolling-guard");
    c = equip(c, "mod-3", "quick-thinking");
    const left = calculateBuild(input(c), catalog).capacity.remaining;
    expect(left).toBeGreaterThanOrEqual(0);
    const { suggestions, tooExpensive } = suggest(c, "nuke");
    expect(tooExpensive).not.toBeNull();
    expect(tooExpensive!.missing).toBeGreaterThan(0);
    expect(tooExpensive!.gain).toBeGreaterThan(suggestions[0]?.gain ?? 0);
  });

  it("waits until a broken build is fixed", () => {
    const c = equip(equip(empty, "mod-1", "flow"), "mod-2", "flow");
    expect(suggest(c, "nuke")).toEqual({ suggestions: [], tooExpensive: null });
  });
});
