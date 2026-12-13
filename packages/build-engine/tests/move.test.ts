import { describe, expect, it } from "vitest";
import {
  createConfiguration,
  moveArcane,
  moveMod,
  moveShard,
  setArcane,
  setMod,
  setPolarity,
  setShard,
} from "../src";
import { warframe } from "./fixtures";

const start = createConfiguration(warframe());
const slotOf = (c: typeof start, id: string) => c.slots.find((s) => s.slotId === id);

describe("moving items between slots", () => {
  it("moves a mod to an empty slot with its rank", () => {
    const c = moveMod(setMod(start, "mod-1", "vitality", 7), "mod-1", "mod-2");
    expect(slotOf(c, "mod-2")).toMatchObject({ modId: "vitality", rank: 7 });
    expect(slotOf(c, "mod-1")).toMatchObject({ modId: null, rank: 0 });
  });

  it("swaps two mods and leaves polarities on their slots", () => {
    let c = setMod(start, "mod-1", "vitality", 10);
    c = setMod(c, "mod-2", "intensify", 5);
    c = setPolarity(c, "mod-1", "vazarin");
    c = moveMod(c, "mod-1", "mod-2");
    expect(slotOf(c, "mod-1")).toEqual({
      slotId: "mod-1",
      modId: "intensify",
      rank: 5,
      polarityOverride: "vazarin",
    });
    expect(slotOf(c, "mod-2")).toEqual({ slotId: "mod-2", modId: "vitality", rank: 10 });
  });

  it("does nothing when there is no mod to move, or nowhere to go", () => {
    expect(moveMod(start, "mod-1", "mod-2")).toBe(start);
    const c = setMod(start, "mod-1", "vitality", 1);
    expect(moveMod(c, "mod-1", "mod-1")).toBe(c);
  });

  it("swaps arcanes, and moves shards with their effect", () => {
    let c = setArcane(setArcane(start, "arcane-1", "a", 5), "arcane-2", "b", 3);
    c = moveArcane(c, "arcane-1", "arcane-2");
    expect(c.arcanes).toEqual([
      { slotId: "arcane-1", arcaneId: "b", rank: 3 },
      { slotId: "arcane-2", arcaneId: "a", rank: 5 },
    ]);
    c = setShard(c, "shard-1", { shardId: "s", effectId: "e" });
    expect(moveShard(c, "shard-1", "shard-4").shards).toEqual([
      { slotId: "shard-4", shardId: "s", configuration: "e" },
    ]);
  });
});
