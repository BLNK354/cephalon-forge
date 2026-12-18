import { describe, expect, it } from "vitest";
import { checkReading } from "./ai";
import { findMods, findWarframe, findWeapon } from "./names";

const reading = {
  warframe: "Saryn",
  goal: "nuke",
  weapon: null,
  weaponGoal: null,
  maxForma: 4,
  includeMods: ["Vitality"],
  excludeMods: [],
  noPrimed: false,
  offTopic: false,
};

describe("typed requests", () => {
  it("accepts an answer that matches the schema", () => {
    expect(checkReading(reading)).toEqual(reading);
    expect(checkReading({ ...reading, warframe: null, goal: null, maxForma: null })).not.toBeNull();
    const weapon = { ...reading, warframe: null, goal: null, weapon: "Soma Prime" };
    expect(checkReading({ ...weapon, weaponGoal: "critical", noPrimed: true })).not.toBeNull();
  });

  it("rejects answers outside the schema", () => {
    expect(checkReading(null)).toBeNull();
    expect(checkReading({ ...reading, goal: "win" })).toBeNull();
    expect(checkReading({ ...reading, maxForma: -1 })).toBeNull();
    expect(checkReading({ ...reading, maxForma: 2.5 })).toBeNull();
    expect(checkReading({ ...reading, includeMods: "Vitality" })).toBeNull();
    expect(checkReading({ ...reading, excludeMods: Array(17).fill("x") })).toBeNull();
    expect(checkReading({ ...reading, offTopic: undefined })).toBeNull();
    expect(checkReading({ ...reading, weaponGoal: "nuke" })).toBeNull();
    expect(checkReading({ ...reading, noPrimed: "yes" })).toBeNull();
    expect(checkReading({ ...reading, weapon: 3 })).toBeNull();
  });

  it("matches names to the game data, ignoring case and punctuation", () => {
    expect(findWarframe("rhino prime")?.id).toBe("rhino-prime");
    expect(findWarframe("Not A Frame")).toBeNull();
    const { found, unknown } = findMods(["vitality", "Primed  Flow", "Vitality", "Made Up Mod"]);
    expect(found.map((m) => m.id)).toEqual(["vitality", "primed-flow"]);
    expect(unknown).toEqual(["Made Up Mod"]);
  });

  it("matches weapons and weapon mods, with one entry per in-game mod", () => {
    expect(findWeapon("soma prime")?.id).toBe("soma-prime");
    expect(findWeapon("Soma P")?.id).toBe("soma-prime");
    expect(findWeapon("Kuva Nukor")?.id).toBe("kuva-nukor");
    expect(findWeapon("Not A Gun")).toBeNull();
    const { found, unknown } = findMods(["Split Chamber", "Pressure Point", "Vitality"], "weapon");
    expect(found.map((m) => m.id)).toEqual([
      "split-chamber",
      "pressure-point-weaponmeleedamagemod",
    ]);
    expect(unknown).toEqual(["Vitality"]);
  });
});
