import { describe, expect, it } from "vitest";
import { ampParts, focusSchools, operatorArcanes } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  ampScore,
  calculateAmpBuild,
  createAmpConfiguration,
  makeAmpBuilds,
  type AmpCatalog,
} from "../src";

const catalog: AmpCatalog = {
  parts: new Map(ampParts.map((p) => [p.id, p])),
  arcanes: new Map(operatorArcanes.map((a) => [a.id, a])),
  schools: new Map(focusSchools.map((s) => [s.id, s])),
};

function amp(
  prismId: string,
  scaffold: string,
  brace: string,
  arcanes: [string, string, number][] = [],
  focusSchool: string | null = null,
): BuildConfiguration {
  const base = createAmpConfiguration(catalog.parts.get(prismId)!, catalog);
  return {
    ...base,
    arcanes: base.arcanes.map((s) => {
      const a = arcanes.find(([slot]) => slot === s.slotId);
      return a ? { slotId: s.slotId, arcaneId: a[1], rank: a[2] } : s;
    }),
    amp: { scaffold, brace, focusSchool },
  };
}

const calc = (prismId: string, configuration: BuildConfiguration) =>
  calculateAmpBuild({ prismId, configuration }, catalog);

describe("Amp calculation", () => {
  it("works out a Raplak, Shraksun and Certus Amp", () => {
    const r = calc("raplak-prism", amp("raplak-prism", "shraksun-scaffold", "certus-brace"));
    expect(r.valid).toBe(true);
    expect(r.energy).toEqual({ pool: 100, rechargeDelay: 2, rechargeRate: 30 });
    const [prism, scaffold] = r.fires;
    expect(prism?.mode).toBe("prism");
    // 38% + Certus's flat 20%.
    expect(prism?.attacks[0]?.criticalChance).toBeCloseTo(0.58);
    expect(prism?.shotDamage).toBe(3000);
    // 3000 × (1 + 0.58 × 1.6) = 5784, twice a second.
    expect(prism?.averageShot).toBeCloseTo(5784);
    expect(prism?.burstDps).toBeCloseTo(11568);
    // 20 energy a second empties 100 in 5 s; 2 s delay and 100 ÷ 30 s to refill.
    expect(prism?.fireTime).toBeCloseTo(5);
    expect(prism?.sustainedDps).toBeCloseTo((11568 * 5) / (5 + 2 + 100 / 30));
    // Hit and explosion together.
    expect(scaffold?.shotDamage).toBe(7500);
    expect(r.rules.map((x) => x.ruleId)).toEqual(["amp-parts", "amp-energy", "amp-damage"]);
  });

  it("counts the brace's energy and Madurai's passives", () => {
    const clapkra = calc("raplak-prism", amp("raplak-prism", "pencha-scaffold", "clapkra-brace"));
    expect(clapkra.energy.pool).toBe(140);
    const madurai = calc(
      "raplak-prism",
      amp("raplak-prism", "pencha-scaffold", "clapkra-brace", [], "madurai"),
    );
    // The Clapkra page: 196 with a maxed Inner Gaze.
    expect(madurai.energy.pool).toBeCloseTo(196);
    expect(madurai.energy.rechargeRate).toBeCloseTo(48);
    const plaga = calc("raplak-prism", amp("raplak-prism", "pencha-scaffold", "plaga-brace"));
    expect(plaga.energy).toEqual({ pool: 80, rechargeDelay: 0.5, rechargeRate: 30 });
    const anspatha = calc("raplak-prism", amp("raplak-prism", "pencha-scaffold", "anspatha-brace"));
    expect(anspatha.energy.rechargeRate).toBe(45);
    // Pencha charges in 0.8 s.
    expect(clapkra.fires[1]?.shotsPerSecond).toBeCloseTo(1.25);
  });

  it("counts Amp arcanes at their rank, and shows Operator arcanes as text", () => {
    const r = calc(
      "raplak-prism",
      amp("raplak-prism", "shraksun-scaffold", "certus-brace", [
        ["amp-1", "virtuos-strike", 3],
        ["amp-2", "virtuos-trojan", 3],
        ["operator-1", "magus-elevate", 5],
      ]),
    );
    expect(r.valid).toBe(true);
    const beam = r.fires[0]!.attacks[0]!;
    expect(beam.criticalMultiplier).toBeCloseTo(2.6 * 1.8);
    expect(beam.damage.viral).toBeCloseTo(2940);
    expect(beam.damage.void).toBeCloseTo(60);
    expect(r.arcanes.map((a) => [a.arcane.id, a.counted])).toEqual([
      ["virtuos-strike", true],
      ["virtuos-trojan", true],
      ["magus-elevate", false],
    ]);
    expect(r.rules.map((x) => x.ruleId)).toContain("amp-arcanes");
    const low = calc(
      "raplak-prism",
      amp("raplak-prism", "shraksun-scaffold", "certus-brace", [["amp-1", "virtuos-strike", 0]]),
    );
    expect(low.fires[0]!.attacks[0]!.criticalMultiplier).toBeCloseTo(2.6 * 1.2);
  });

  it("refuses wrong parts, wrong arcanes and mixed Mote parts", () => {
    const wrong = calc(
      "raplak-prism",
      amp("raplak-prism", "certus-brace", "mote-brace", [
        ["amp-1", "magus-vigor", 0],
        ["operator-1", "virtuos-fury", 0],
      ]),
    );
    expect(wrong.errors.map((e) => e.code).sort()).toEqual([
      "MOTE_AMP",
      "WRONG_ARCANE",
      "WRONG_ARCANE",
      "WRONG_PART",
    ]);
    const twice = calc(
      "raplak-prism",
      amp("raplak-prism", "shraksun-scaffold", "certus-brace", [
        ["amp-1", "virtuos-fury", 0],
        ["amp-2", "virtuos-fury", 0],
      ]),
    );
    expect(twice.errors.map((e) => e.code)).toEqual(["DUPLICATE_ARCANE"]);
    expect(
      calc("certus-brace", amp("raplak-prism", "shraksun-scaffold", "certus-brace")).valid,
    ).toBe(false);
  });

  it("builds the Mote Amp with its own parts and no second fire", () => {
    const config = createAmpConfiguration(catalog.parts.get("mote-prism")!, catalog);
    expect(config.amp).toEqual({
      scaffold: "mote-scaffold",
      brace: "mote-brace",
      focusSchool: null,
    });
    const r = calc("mote-prism", config);
    expect(r.valid).toBe(true);
    expect(r.fires.map((f) => f.mode)).toEqual(["prism"]);
    expect(
      calc("mote-prism", amp("mote-prism", "shraksun-scaffold", "mote-brace")).errors[0]?.code,
    ).toBe("MOTE_AMP");
  });
});

describe("Amp maker", () => {
  it("finds the strongest scaffold, brace and arcanes for a prism", () => {
    const goal = { fire: "both", metric: "sustained" } as const;
    const [best] = makeAmpBuilds(catalog, goal, { prismId: "raplak-prism" });
    expect(best?.prismId).toBe("raplak-prism");
    expect(best?.result.valid).toBe(true);
    // Better than the same Amp without arcanes, and than a plain Shraksun and Certus.
    const plain = calc("raplak-prism", amp("raplak-prism", "shraksun-scaffold", "certus-brace"));
    expect(best!.score).toBeGreaterThan(ampScore(plain, goal));
    expect(best!.configuration.arcanes.filter((a) => a.arcaneId)).toHaveLength(2);
  });

  it("ranks every prism and keeps the Operator's school and arcanes", () => {
    const base = amp(
      "raplak-prism",
      "shraksun-scaffold",
      "certus-brace",
      [["operator-1", "magus-vigor", 5]],
      "madurai",
    );
    const results = makeAmpBuilds(catalog, { fire: "prism", metric: "burst" }, { base, limit: 3 });
    expect(results).toHaveLength(3);
    expect(results[0]!.score).toBeGreaterThanOrEqual(results[1]!.score);
    expect(results.some((r) => r.prismId === "mote-prism")).toBe(false);
    for (const r of results) {
      expect(r.configuration.amp?.focusSchool).toBe("madurai");
      expect(r.configuration.arcanes.find((a) => a.slotId === "operator-1")?.arcaneId).toBe(
        "magus-vigor",
      );
    }
  });
});
