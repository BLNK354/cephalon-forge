import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  ARCANE_SLOTS,
  blockingSaveErrors,
  calculateBuild,
  createConfiguration,
  setArcane,
  setMod,
  setShard,
  SHARD_SLOTS,
  type EngineCatalog,
} from "../src";

const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

function run(change: (c: BuildConfiguration) => BuildConfiguration, warframeId = "saryn-prime") {
  const configuration = change(createConfiguration(catalog.warframes.get(warframeId)!));
  return calculateBuild({ warframeId, gameDataVersion: "v2", configuration }, catalog);
}
const codes = (list: { code: string }[]) => list.map((i) => i.code);
const shard = (shardId: string, effectId: string) => ({ shardId, effectId });

describe("Archon Shards", () => {
  it("adds Ability Strength to mod bonuses (Intensify + regular + Tauforged Crimson)", () => {
    const r = run((c) => {
      c = setMod(c, "mod-1", "intensify", 5);
      c = setShard(c, "shard-1", shard("crimson-archon-shard", "ability-strength"));
      return setShard(c, "shard-2", shard("tauforged-crimson-archon-shard", "ability-strength"));
    });
    expect(r.errors).toEqual([]);
    expect(r.stats.abilityStrength).toBe(1.55);
  });

  it("allows the same effect in all five slots", () => {
    const r = run((c) =>
      SHARD_SLOTS.reduce(
        (acc, slot) =>
          setShard(acc, slot, shard("tauforged-crimson-archon-shard", "ability-duration")),
        c,
      ),
    );
    expect(r.valid).toBe(true);
    expect(r.stats.abilityDuration).toBe(1.75);
  });

  it("keeps Azure's flat amounts apart from percent bonuses", () => {
    const r = run((c) => {
      c = setMod(c, "mod-1", "vitality", 10);
      c = setShard(c, "shard-1", shard("azure-archon-shard", "health"));
      return setShard(c, "shard-2", shard("tauforged-azure-archon-shard", "health"));
    });
    expect(r.statLines.find((l) => l.statId === "health")).toMatchObject({ bonus: 1, flat: 375 });
  });

  it("warns and adds nothing when the Warframe lacks the stat", () => {
    const inaros = run(
      (c) => setShard(c, "shard-1", shard("azure-archon-shard", "shields")),
      "inaros",
    );
    expect(codes(inaros.warnings)).toContain("SHARD_NO_EFFECT");
    expect(inaros.stats.shieldsFlat).toBe(0);
    const lavos = run(
      (c) => setShard(c, "shard-1", shard("azure-archon-shard", "energy")),
      "lavos",
    );
    expect(codes(lavos.warnings)).toContain("SHARD_NO_EFFECT");
  });

  it("calculates only the plain stat effects", () => {
    const calculated = new Set<string>();
    for (const s of shards) {
      for (const e of s.effects) {
        const r = run((c) => setShard(c, "shard-1", shard(s.id, e.id)));
        expect(r.errors, `${s.id} ${e.id}`).toEqual([]);
        if (r.coverage[0]?.implementation === "implemented") calculated.add(`${s.color}:${e.id}`);
      }
    }
    expect([...calculated].sort()).toEqual([
      "azure:armor",
      "azure:energy",
      "azure:health",
      "azure:shields",
      "crimson:ability-duration",
      "crimson:ability-strength",
    ]);
  });

  it("rejects unknown shards, foreign effects and missing effects, and blocks saving them", () => {
    const unknown = run((c) => setShard(c, "shard-1", shard("ruby", "health")));
    expect(codes(blockingSaveErrors(unknown))).toEqual(["UNKNOWN_SHARD"]);
    const foreign = run((c) => setShard(c, "shard-1", shard("amber-archon-shard", "health")));
    expect(codes(blockingSaveErrors(foreign))).toEqual(["INVALID_SHARD_EFFECT"]);
    const none = run((c) => ({
      ...c,
      shards: [{ slotId: "shard-1", shardId: "amber-archon-shard" }],
    }));
    expect(codes(blockingSaveErrors(none))).toEqual(["INVALID_SHARD_EFFECT"]);
  });

  it("rejects slots that don't exist or repeat", () => {
    const s = { shardId: "azure-archon-shard", configuration: "health" };
    const r = run((c) => ({
      ...c,
      shards: [
        { slotId: "shard-6", ...s },
        { slotId: "shard-1", ...s },
        { slotId: "shard-1", ...s },
      ],
    }));
    expect(codes(r.errors)).toEqual(["INVALID_SLOT", "DUPLICATE_SLOT"]);
    expect(r.stats.healthFlat).toBe(150);
  });
});

describe("arcanes", () => {
  it("never counts a conditional arcane, but says it isn't calculated", () => {
    const r = run((c) => setArcane(c, "arcane-1", "molt-augmented", 5));
    expect(r.stats.abilityStrength).toBe(1);
    expect(r.coverage).toContainEqual(
      expect.objectContaining({
        sourceKind: "arcane",
        sourceName: "Molt Augmented",
        implementation: "not_implemented",
      }),
    );
    expect(codes(r.warnings)).toContain("EFFECTS_NOT_CALCULATED");
  });

  it("only calculates the revive, for every arcane at every rank", () => {
    for (const a of arcanes) {
      for (let rank = 0; rank <= a.maxRank; rank++) {
        const r = run((c) => setArcane(c, "arcane-1", a.id, rank));
        expect(r.errors, a.id).toEqual([]);
        const done = r.coverage.filter((e) => e.implementation === "implemented");
        expect(
          done.map((e) => e.text),
          `${a.id} rank ${rank}`,
        ).toEqual(rank >= 3 ? ["+1 Arcane Revive"] : []);
      }
    }
  });

  it("adds a revive per arcane from rank 3", () => {
    const at = (rank: number) =>
      run((c) => {
        c = setArcane(c, "arcane-1", "arcane-energize", rank);
        return setArcane(c, "arcane-2", "arcane-grace", 5);
      }).stats.arcaneRevives;
    expect(at(2)).toBe(1);
    expect(at(3)).toBe(2);
  });

  it("flags the same arcane twice as a gameplay problem, so it can be saved as a draft", () => {
    const r = run((c) =>
      ARCANE_SLOTS.reduce((acc, slot) => setArcane(acc, slot, "arcane-grace", 5), c),
    );
    expect(codes(r.errors)).toEqual(["DUPLICATE_ARCANE"]);
    expect(blockingSaveErrors(r)).toEqual([]);
  });

  it("rejects unknown arcanes and impossible ranks", () => {
    const unknown = run((c) => setArcane(c, "arcane-1", "nope", 0));
    expect(codes(unknown.errors)).toEqual(["UNKNOWN_ARCANE"]);
    const overRank = run((c) => setArcane(c, "arcane-1", "arcane-grace", 6));
    expect(codes(overRank.errors)).toEqual(["INVALID_RANK"]);
  });
});

describe("configuration helpers", () => {
  it("replaces, keeps slot order, and drops emptied slots", () => {
    let c = createConfiguration(catalog.warframes.get("saryn-prime")!);
    c = setShard(c, "shard-2", shard("azure-archon-shard", "armor"));
    c = setShard(c, "shard-1", shard("azure-archon-shard", "health"));
    c = setShard(c, "shard-2", shard("amber-archon-shard", "casting-speed"));
    expect(c.shards.map((s) => [s.slotId, s.configuration])).toEqual([
      ["shard-1", "health"],
      ["shard-2", "casting-speed"],
    ]);
    expect(setShard(c, "shard-1", null).shards).toHaveLength(1);
    const withArcane = setArcane(c, "arcane-1", "arcane-grace", 5);
    expect(setArcane(withArcane, "arcane-1", null).arcanes).toEqual([]);
  });
});
