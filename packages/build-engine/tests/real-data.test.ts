import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import {
  calculateBuild,
  createConfiguration,
  isPickable,
  setMod,
  slotLayout,
  type EngineCatalog,
} from "../src";

// Integration against the published catalog. The engine itself never imports
// game data; only these tests do.
const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};
const get = <T>(map: ReadonlyMap<string, T>, id: string) => {
  const v = map.get(id);
  if (!v) throw new Error(`missing ${id} in catalog`);
  return v;
};

describe("real catalog", () => {
  it("lays out every Warframe without errors", () => {
    for (const w of warframes) {
      const r = calculateBuild(
        { warframeId: w.id, gameDataVersion: "v1", configuration: createConfiguration(w) },
        catalog,
      );
      expect(r.errors, w.id).toEqual([]);
      expect(r.forma.total, w.id).toBe(0);
    }
  });

  it("gives Jade two aura slots", () => {
    expect(
      slotLayout(get(catalog.warframes, "jade")).filter((s) => s.kind === "aura"),
    ).toHaveLength(2);
  });

  it("calculates a typical Saryn Prime build", () => {
    const saryn = get(catalog.warframes, "saryn-prime");
    let c = createConfiguration(saryn);
    // Saryn Prime defaults: aura vazarin; mod-1 naramon, mod-2 vazarin, mod-3 madurai.
    c = setMod(c, "aura-1", "corrosive-projection", 5); // naramon aura in vazarin slot: mismatch
    c = setMod(c, "mod-1", "intensify", 5); // madurai mod in naramon slot: mismatch
    c = setMod(c, "mod-3", "vitality", 10); // vazarin mod in madurai slot: mismatch
    const r = calculateBuild(
      { warframeId: saryn.id, gameDataVersion: "v1", configuration: c },
      catalog,
    );
    expect(r.errors).toEqual([]);
    // Corrosive Projection: |-2|+5 = 7, mismatched → floor(5.6) = 5
    expect(r.capacity.auraBonus).toBe(5);
    // Intensify 6+5=11 mismatched → 14; Vitality 2+10=12 mismatched → 15
    expect(r.capacity.used).toBe(29);
    expect(r.capacity.maximum).toBe(65);
  });

  it("offers no Conclave or other-Warframe mods in the picker", () => {
    const saryn = get(catalog.warframes, "saryn-prime");
    const pickable = mods.filter((m) => isPickable(m, "normal", saryn));
    expect(pickable.some((m) => m.sourceVariant === "pvp")).toBe(false);
    expect(pickable.some((m) => m.id === "intensify")).toBe(true);
    expect(pickable.some((m) => m.compatibility.kind === "aura")).toBe(false);
  });
});
