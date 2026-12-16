import { describe, expect, it } from "vitest";
import { checkReading } from "./ai";
import { findMods, findWarframe } from "./names";

const reading = {
  warframe: "Saryn",
  goal: "nuke",
  maxForma: 4,
  includeMods: ["Vitality"],
  excludeMods: [],
  offTopic: false,
};

describe("typed requests", () => {
  it("accepts an answer that matches the schema", () => {
    expect(checkReading(reading)).toEqual(reading);
    expect(checkReading({ ...reading, warframe: null, goal: null, maxForma: null })).not.toBeNull();
  });

  it("rejects answers outside the schema", () => {
    expect(checkReading(null)).toBeNull();
    expect(checkReading({ ...reading, goal: "win" })).toBeNull();
    expect(checkReading({ ...reading, maxForma: -1 })).toBeNull();
    expect(checkReading({ ...reading, maxForma: 2.5 })).toBeNull();
    expect(checkReading({ ...reading, includeMods: "Vitality" })).toBeNull();
    expect(checkReading({ ...reading, excludeMods: Array(17).fill("x") })).toBeNull();
    expect(checkReading({ ...reading, offTopic: undefined })).toBeNull();
  });

  it("matches names to the game data, ignoring case and punctuation", () => {
    expect(findWarframe("rhino prime")?.id).toBe("rhino-prime");
    expect(findWarframe("Not A Frame")).toBeNull();
    const { found, unknown } = findMods(["vitality", "Primed  Flow", "Vitality", "Made Up Mod"]);
    expect(found.map((m) => m.id)).toEqual(["vitality", "primed-flow"]);
    expect(unknown).toEqual(["Made Up Mod"]);
  });
});
