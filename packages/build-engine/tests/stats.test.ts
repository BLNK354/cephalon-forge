import { describe, expect, it } from "vitest";
import { arcanes, mods, shards, warframes } from "@cephalon-forge/game-data";
import {
  calculateBuild,
  createConfiguration,
  parseEffectLine,
  setMod,
  type BuildCalculationResult,
  type EngineCatalog,
} from "../src";

const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
  arcanes: new Map(arcanes.map((a) => [a.id, a])),
  shards: new Map(shards.map((s) => [s.id, s])),
};

/** Builds a configuration on a Warframe with mods in mod-1, mod-2, … at the given ranks. */
function build(
  warframeId: string,
  equip: [modId: string, rank?: number][],
): BuildCalculationResult {
  const w = catalog.warframes.get(warframeId)!;
  let c = createConfiguration(w);
  equip.forEach(([modId, rank], i) => {
    const m = catalog.mods.get(modId);
    if (!m) throw new Error(`fixture mod ${modId} missing from catalog`);
    c = setMod(c, `mod-${i + 1}`, modId, rank ?? m.maxRank);
  });
  return calculateBuild({ warframeId, gameDataVersion: "v1", configuration: c }, catalog);
}

const line = (r: BuildCalculationResult, id: string) => r.statLines.find((l) => l.statId === id)!;

describe("parseEffectLine", () => {
  it("reads exact stat lines, including negatives and decimals", () => {
    expect(parseEffectLine("+30% Ability Strength")).toMatchObject({
      stat: "abilityStrength",
      value: 0.3,
    });
    expect(parseEffectLine("-27.5% Ability Duration")).toMatchObject({
      stat: "abilityDuration",
      value: -0.275,
    });
    expect(parseEffectLine("+185% Energy Max")).toMatchObject({ stat: "energy", value: 1.85 });
  });

  it("never counts conditional or unrelated text", () => {
    expect(
      parseEffectLine("Restoring health with abilities grants +30% Ability Strength for 10s."),
    ).toBeNull();
    expect(parseEffectLine("+11% Tau Resistance")).toBeNull();
    expect(parseEffectLine("Squad receives +60% Melee Damage")).toBeNull();
  });
});

describe("ability stats (additive from 100%)", () => {
  it("starts every ability stat at 100% on an empty build", () => {
    const r = build("saryn-prime", []);
    for (const id of ["abilityStrength", "abilityDuration", "abilityEfficiency", "abilityRange"]) {
      expect(r.stats[id], id).toBe(1);
    }
  });

  it("adds Intensify and Transient Fortitude", () => {
    const r = build("saryn-prime", [["intensify"], ["transient-fortitude"]]);
    expect(r.stats.abilityStrength).toBe(1.85);
    expect(r.stats.abilityDuration).toBe(0.725);
  });

  it("uses the effect text of the equipped rank", () => {
    const r = build("saryn-prime", [["intensify", 0]]);
    expect(r.stats.abilityStrength).toBe(1.05);
  });

  it("combines positive and negative efficiency", () => {
    const r = build("saryn-prime", [["blind-rage"], ["streamline"]]);
    expect(r.stats.abilityStrength).toBe(1.99);
    expect(r.stats.abilityEfficiency).toBe(0.75);
    expect(line(r, "abilityEfficiency").energyCostMultiplier).toBe(1.25);
  });
});

describe("energy cost (wiki: cost × max(200% − efficiency, 25%))", () => {
  it("matches the wiki example: 25 energy with Streamline costs 17.5", () => {
    const r = build("saryn-prime", [["streamline"]]);
    expect(25 * r.stats.energyCostMultiplier!).toBe(17.5);
  });

  it("never drops below 25% of base cost", () => {
    const r = build("saryn-prime", [["streamline"], ["fleeting-expertise"]]);
    expect(r.stats.abilityEfficiency).toBeGreaterThan(1.75);
    expect(r.stats.energyCostMultiplier).toBe(0.25);
  });
});

describe("survivability", () => {
  it("reports Vitality as +100% Health without inventing a rank 30 value", () => {
    const r = build("excalibur", [["vitality"]]);
    const health = line(r, "health");
    expect(health.bonus).toBe(1);
    expect(health.value).toBeNull();
    // Wiki: Excalibur rank 30 Health 370 × (1 + 1.0) = 740. Our multiplier agrees:
    expect(370 * (1 + health.bonus)).toBe(740);
  });

  it("reports Primed Flow as +185% Energy", () => {
    expect(line(build("volt-prime", [["primed-flow"]]), "energy").bonus).toBe(1.85);
  });

  it("stacks different Health mods additively", () => {
    const r = build("excalibur", [["vitality"], ["umbral-fiber"]]);
    expect(line(r, "health").bonus).toBe(1);
    expect(line(r, "armor").bonus).toBeGreaterThan(0);
  });
});

describe("sprint speed", () => {
  it("multiplies the Warframe's sprint stat by (1 + bonuses)", () => {
    const r = build("frost", [["rush"]]);
    // Frost's source sprint stat is 0.95 (0.94999999 in the data, rounded).
    expect(r.stats.sprintSpeed).toBe(1.235);
  });
});

describe("coverage", () => {
  it("marks conditional effect text as not calculated, with a warning", () => {
    const r = build("saryn-prime", [["archon-intensify"]]);
    expect(r.stats.abilityStrength).toBe(1.3);
    const missing = r.coverage.filter((c) => c.implementation === "not_implemented");
    expect(missing.map((c) => c.text)).toEqual([
      "Restoring health with abilities grants +30% Ability Strength for 10s.",
    ]);
    expect(r.warnings.map((w) => w.code)).toContain("EFFECTS_NOT_CALCULATED");
  });

  it("flags set mods whose set bonus isn't calculated", () => {
    const r = build("saryn-prime", [["umbral-intensify"]]);
    expect(r.stats.abilityStrength).toBe(1.44);
    expect(r.warnings.map((w) => w.code)).toContain("SET_BONUS_NOT_CALCULATED");
  });

  it("marks range effects as implemented but unverified", () => {
    const r = build("saryn-prime", [["stretch"]]);
    const c = r.coverage.find((x) => x.sourceId === "stretch")!;
    expect(c).toMatchObject({ implementation: "implemented", verification: "unverified" });
    expect(r.rules.find((x) => x.ruleId === "ability-range-stacking")?.status).toBe("unverified");
  });

  it("ignores mods that failed validation", () => {
    const w = catalog.warframes.get("saryn-prime")!;
    let c = setMod(createConfiguration(w), "mod-1", "intensify", 5);
    c = setMod(c, "mod-2", "umbral-intensify", 5); // variant clash → error
    const r = calculateBuild(
      { warframeId: w.id, gameDataVersion: "v1", configuration: c },
      catalog,
    );
    expect(r.errors.map((e) => e.code)).toContain("DUPLICATE_MOD");
    expect(r.stats.abilityStrength).toBe(1.3);
  });

  it("parses every standard Warframe stat line the catalog contains", () => {
    // Guard against silent misses: every line that names one of our stats must parse.
    const named =
      /% (Ability (Strength|Duration|Efficiency|Range)|Health|Shield Capacity|Energy Max|Armor|Sprint Speed)$/;
    for (const m of mods) {
      for (const text of m.rankDescriptions?.flat() ?? []) {
        if (/^[+-]?\d+(\.\d+)?%/.test(text) && named.test(text)) {
          expect(parseEffectLine(text), `${m.id}: ${text}`).not.toBeNull();
        }
      }
    }
  });
});
