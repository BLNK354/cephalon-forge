import { describe, expect, it } from "vitest";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import {
  calculateBuild,
  compareBuilds,
  createConfiguration,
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

function build(
  warframeId: string,
  equip: Record<string, number>,
  shardIds: [string, string][] = [],
) {
  let c: BuildConfiguration = createConfiguration(catalog.warframes.get(warframeId)!);
  Object.entries(equip).forEach(([id, rank], i) => {
    c = setMod(c, `mod-${i + 1}`, id, rank);
  });
  shardIds.forEach(([id, effect], i) => {
    c = setShard(c, `shard-${i + 1}`, { shardId: id, effectId: effect });
  });
  return calculateBuild({ warframeId, gameDataVersion: "v1", configuration: c }, catalog);
}

const ids = (items: { id: string }[]) => items.map((i) => i.id);

describe("comparing builds", () => {
  it("gives what B has more or less of", () => {
    const { stats } = compareBuilds(
      build("saryn-prime", { intensify: 5, vitality: 10 }),
      build("saryn-prime", { stretch: 5, vitality: 10 }),
      true,
    );
    const stat = (id: string) => stats.find((s) => s.statId === id)!;
    expect(stat("abilityStrength")).toMatchObject({ change: { percent: -0.3 }, higher: "a" });
    expect(stat("abilityRange")).toMatchObject({ change: { percent: 0.45 }, higher: "b" });
    expect(stat("health")).toMatchObject({ change: { percent: 0, flat: 0 }, higher: null });
  });

  it("finds shared and different mods in any slot, with their ranks", () => {
    const { mods: m } = compareBuilds(
      build("saryn-prime", { intensify: 5, vitality: 10 }),
      build("saryn-prime", { stretch: 5, intensify: 2 }),
      true,
    );
    expect(ids(m.onlyA)).toEqual(["vitality"]);
    expect(ids(m.onlyB)).toEqual(["stretch"]);
    expect(m.both).toMatchObject([{ a: { id: "intensify", rank: 5 }, b: { rank: 2 } }]);
  });

  it("counts shards of one kind one by one, and tells their effects apart", () => {
    const shard = shards.find((s) => s.effects.length > 1)!;
    const [x, y] = [shard.effects[0]!.id, shard.effects[1]!.id];
    const { shards: s } = compareBuilds(
      build("saryn-prime", {}, [
        [shard.id, x],
        [shard.id, x],
      ]),
      build("saryn-prime", {}, [
        [shard.id, y],
        [shard.id, x],
      ]),
      true,
    );
    expect(s.both).toHaveLength(1);
    expect(s.onlyA.map((i) => i.effectId)).toEqual([x]);
    expect(s.onlyB.map((i) => i.effectId)).toEqual([y]);
  });

  it("doesn't compare bonuses on different base values", () => {
    const { stats } = compareBuilds(
      build("saryn-prime", { vitality: 10 }),
      build("rhino", { intensify: 5 }),
      false,
    );
    const stat = (id: string) => stats.find((s) => s.statId === id)!;
    expect(stat("health")).toMatchObject({ change: null, higher: null });
    expect(stat("abilityStrength").higher).toBe("b");
    // Sprint Speed is a known number for every Warframe.
    expect(stat("sprintSpeed").change).not.toBeNull();
  });
});
