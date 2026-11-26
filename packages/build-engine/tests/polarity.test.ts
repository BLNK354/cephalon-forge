import { describe, expect, it } from "vitest";
import { auraBonus, modDrain, normalizeSlotPolarity } from "../src";
import { mod } from "./fixtures";

// Reference values from the Warframe wiki (see src/rules/registry.ts).
const serration = mod({ id: "serration", name: "Serration", baseDrain: 4, maxRank: 10 });
const steelCharge = mod({ id: "steel-charge", name: "Steel Charge", baseDrain: -4, maxRank: 5 });
const primedSteadyHands = mod({
  id: "psh",
  name: "Primed Steady Hands",
  polarity: "naramon",
  baseDrain: 2,
  maxRank: 10,
});
const umbral = mod({ id: "umbral", name: "Umbral Vitality", polarity: "umbra", baseDrain: 6 });

describe("mod drain (wiki reference values)", () => {
  it("Serration costs 14 at max rank in a slot without polarity", () => {
    expect(modDrain(serration, 10, null).drain).toBe(14);
  });

  it("Serration costs 7 in a matching Madurai slot", () => {
    expect(modDrain(serration, 10, "madurai").drain).toBe(7);
  });

  it("Primed Steady Hands costs 12 at max rank (Hotfix 38.5.9)", () => {
    expect(modDrain(primedSteadyHands, 10, null).drain).toBe(12);
  });

  it("drain grows by 1 per rank", () => {
    expect([0, 1, 5].map((r) => modDrain(serration, r, null).drain)).toEqual([4, 5, 9]);
  });
});

describe("matching polarity rounds up", () => {
  it.each([
    [1, 1],
    [3, 2],
    [9, 5],
    [14, 7],
    [15, 8],
  ])("drain %i → %i", (raw, expected) => {
    const m = mod({ id: "m", name: "M", baseDrain: raw });
    expect(modDrain(m, 0, "madurai").drain).toBe(expected);
  });
});

describe("mismatched polarity follows the wiki's +25% table", () => {
  // Mod page: 0-1 → +0, 2-5 → +1, 6-9 → +2, 10-13 → +3, 14-16 → +4
  it.each([
    [0, 0],
    [1, 1],
    [2, 3],
    [5, 6],
    [6, 8],
    [9, 11],
    [10, 13],
    [13, 16],
    [14, 18],
    [16, 20],
  ])("drain %i → %i", (raw, expected) => {
    const m = mod({ id: "m", name: "M", baseDrain: raw });
    expect(modDrain(m, 0, "vazarin").drain).toBe(expected);
  });

  it("reports the rule as conflicting between sources", () => {
    expect(modDrain(serration, 10, "vazarin").rules).toContain("mismatchedPolarity");
  });
});

describe("universal (Omni Forma) slots", () => {
  it("halve any non-Umbra mod, rounded up", () => {
    expect(modDrain(serration, 10, "universal").drain).toBe(7);
  });

  it("don't penalise Umbra mods (no halving, no mismatch)", () => {
    expect(modDrain(umbral, 5, "universal").drain).toBe(11);
  });

  it("treat the source's 'aura' slot polarity as universal", () => {
    expect(normalizeSlotPolarity("aura")).toBe("universal");
    expect(normalizeSlotPolarity(null)).toBeNull();
  });
});

describe("Umbra", () => {
  it("Umbra mods match Umbra slots", () => {
    expect(modDrain(umbral, 5, "umbra").drain).toBe(6);
  });

  it("cross-polarity Umbra cases are marked unverified", () => {
    expect(modDrain(umbral, 5, "madurai").rules).toContain("umbraCrossPolarity");
    expect(modDrain(serration, 10, "umbra").rules).toContain("umbraCrossPolarity");
  });
});

describe("aura bonus (wiki reference values)", () => {
  it("Steel Charge adds 9 at max rank", () => {
    expect(auraBonus(steelCharge, 5, null).drain).toBe(-9);
  });

  it("doubles to 18 in a matching slot", () => {
    expect(auraBonus(steelCharge, 5, "madurai").drain).toBe(-18);
  });

  it("gives 80% rounded down in a mismatched slot", () => {
    expect(auraBonus(steelCharge, 5, "naramon").drain).toBe(-7);
  });

  it("is doubled in a universal slot, flagged unverified", () => {
    const r = auraBonus(steelCharge, 5, "universal");
    expect(r.drain).toBe(-18);
    expect(r.rules).toContain("universalAura");
  });
});
