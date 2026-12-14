import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  createConfiguration,
  explainItem,
  setArcane,
  setMod,
  setShard,
  type EngineCatalog,
} from "../src";

const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};
const excalibur = createConfiguration(catalog.warframes.get("excalibur")!);
const equip = (c: BuildConfiguration, slotId: string, id: string) =>
  setMod(c, slotId, id, catalog.mods.get(id)!.maxRank);
const explain = (configuration: BuildConfiguration, slotId: string) =>
  explainItem({ warframeId: "excalibur", gameDataVersion: "v2", configuration }, catalog, slotId);

describe("what an item does for a build", () => {
  it("says nothing about an empty slot", () => {
    expect(explain(excalibur, "mod-1")).toBeNull();
    expect(explain(excalibur, "arcane-1")).toBeNull();
  });

  it("compares the build with and without the mod", () => {
    const e = explain(equip(excalibur, "mod-1", "intensify"), "mod-1")!;
    expect(e.stats).toHaveLength(1);
    expect(e.stats[0]).toMatchObject({ statId: "abilityStrength", higher: "b" });
    expect(e.stats[0]!.a!.value).toBe(1);
    expect(e.stats[0]!.b!.value).toBe(1.3);
    expect(e.level).toBeNull();
    expect(e.scores.length).toBeGreaterThan(0);
    const gains = e.scores.map((s) => Math.abs(s.with - s.without));
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
  });

  it("shows the levels a survival mod adds", () => {
    const e = explain(equip(excalibur, "mod-1", "vitality"), "mod-1")!;
    expect(e.level).toEqual({ without: 49, with: 63 });
  });

  it("shows what a mod costs as well", () => {
    const e = explain(equip(excalibur, "mod-1", "blind-rage"), "mod-1")!;
    const higher = Object.fromEntries(e.stats.map((s) => [s.statId, s.higher]));
    expect(higher).toEqual({ abilityStrength: "b", abilityEfficiency: "a" });
    expect(e.energyCost!.with).toBeGreaterThan(e.energyCost!.without);
  });

  it("notices efficiency beyond the minimum energy cost", () => {
    const low = equip(equip(excalibur, "mod-1", "streamline"), "mod-2", "boreals-hatred");
    expect(explain(low, "mod-2")!.efficiencyWasted).toBe(false);
    // +60% and +55% are already past the +75% where energy costs stop falling.
    let c = equip(excalibur, "mod-1", "fleeting-expertise");
    c = equip(equip(c, "mod-2", "primed-streamline"), "mod-3", "boreals-hatred");
    expect(explain(c, "mod-3")).toMatchObject({ efficiencyWasted: true, energyCost: null });
  });

  it("says when the build only fits because of its aura", () => {
    let c: BuildConfiguration = { ...excalibur, orokinReactor: false };
    c = equip(equip(c, "aura-1", "steel-charge"), "mod-1", "intensify");
    c = equip(equip(c, "mod-2", "vitality"), "mod-3", "continuity");
    expect(explain(c, "aura-1")!.overCapacityWithout).toBe(6);
    expect(explain(c, "mod-1")!.overCapacityWithout).toBe(0);
  });

  it("lists effects that aren't calculated", () => {
    const e = explain(equip(excalibur, "mod-1", "adaptation"), "mod-1")!;
    expect(e.stats).toEqual([]);
    expect(e.notCalculated.length).toBeGreaterThan(0);
  });

  it("marks a mod that breaks a rule as not counted", () => {
    const c = equip(equip(excalibur, "mod-1", "vitality"), "mod-2", "vitality");
    expect(explain(c, "mod-2")).toMatchObject({ counted: false, stats: [], level: null });
  });

  it("notices mod sets", () => {
    const c = equip(equip(excalibur, "mod-1", "umbral-vitality"), "mod-2", "intensify");
    expect(explain(c, "mod-1")!.setBonus).toBe(true);
    expect(explain(c, "mod-2")!.setBonus).toBe(false);
  });

  it("explains arcanes and shards", () => {
    const arcane = catalog.arcanes.get("arcane-energize")!;
    const a = explain(setArcane(excalibur, "arcane-1", arcane.id, arcane.maxRank), "arcane-1")!;
    expect(a.notCalculated.length).toBeGreaterThan(0);

    const shard = [...catalog.shards.values()].find(
      (s) => !s.tauforged && s.effects.some((e) => /Health$/.test(e.text)),
    )!;
    const effectId = shard.effects.find((e) => /Health$/.test(e.text))!.id;
    const s = explain(setShard(excalibur, "shard-1", { shardId: shard.id, effectId }), "shard-1")!;
    expect(s.stats.map((x) => x.statId)).toEqual(["health"]);
    expect(s.level!.with).toBeGreaterThan(49);
  });
});
