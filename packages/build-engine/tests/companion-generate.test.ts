import { describe, expect, it } from "vitest";
import { companionMods, companionParts, companions } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateCompanionBuild,
  COMPANION_PICKS,
  createCompanionConfiguration,
  makeCompanionBuilds,
  scoreCompanionResult,
  type CompanionBuildGoal,
  type CompanionCatalog,
  type MakeCompanionBuildsOptions,
} from "../src";

const catalog: CompanionCatalog = {
  companions: new Map(companions.map((c) => [c.id, c])),
  companionMods: new Map(companionMods.map((m) => [m.id, m])),
  companionParts: new Map(companionParts.map((p) => [p.id, p])),
};

function start(companionId: string, change: Partial<BuildConfiguration> = {}) {
  const companion = catalog.companions.get(companionId)!;
  return {
    companionId,
    gameDataVersion: "test",
    configuration: {
      ...createCompanionConfiguration(companion, catalog.companionParts.values()),
      orokinReactor: true,
      ...change,
    },
  };
}

function make(
  companionId: string,
  goal: CompanionBuildGoal,
  options: Partial<MakeCompanionBuildsOptions> = {},
  change: Partial<BuildConfiguration> = {},
) {
  const input = start(companionId, change);
  const made = makeCompanionBuilds(input, catalog, goal, { maxForma: 4, ...options });
  for (const b of made) {
    const result = calculateCompanionBuild({ ...input, configuration: b.configuration }, catalog);
    expect(result.valid, JSON.stringify(result.errors)).toBe(true);
    expect(result.forma.total).toBe(b.forma);
  }
  return made;
}

const modsOf = (c: BuildConfiguration) => c.slots.map((s) => s.modId).filter((id) => id !== null);

describe("companion goal scores", () => {
  it("lists only mods that exist, each once per goal", () => {
    for (const picks of Object.values(COMPANION_PICKS)) {
      for (const p of picks) expect(catalog.companionMods.has(p.id), p.id).toBe(true);
      expect(new Set(picks.map((p) => p.id)).size).toBe(picks.length);
    }
  });

  it("gives a bare companion no points, and counts toughness and picks", () => {
    const carrier = catalog.companions.get("carrier-prime")!;
    const bare = calculateCompanionBuild(start("carrier-prime"), catalog);
    expect(scoreCompanionResult(bare, carrier, "survival").score).toBe(0);

    const config = start("carrier-prime").configuration;
    ["vacuum", "guardian", "enhanced-vitality"].forEach((id, i) => {
      config.slots[i]!.modId = id;
      config.slots[i]!.rank = catalog.companionMods.get(id)!.maxRank;
    });
    const r = calculateCompanionBuild(
      { ...start("carrier-prime"), configuration: config },
      catalog,
    );
    const support = scoreCompanionResult(r, carrier, "support");
    expect(support.picks.map((p) => p.id)).toEqual(["vacuum", "guardian"]);
    expect(support.parts[1]).toMatchObject({ points: 40, maxPoints: 70 });
    // Carrier Prime is mostly health, so +250% Health alone reaches support's 3× target,
    // but not survival's 7×.
    expect(support.parts[0]!.amount).toBeGreaterThan(3);
    expect(support.parts[0]!.points).toBe(30);
    const survival = scoreCompanionResult(r, carrier, "survival");
    expect(survival.parts[0]!.points).toBeLessThan(80);
    expect(survival.picks).toEqual([]);
  });
});

describe("the companion build maker", () => {
  it("makes a sentinel tough, with a Regen first", () => {
    const [best] = make("carrier-prime", "survival");
    const mods = modsOf(best!.configuration);
    expect(mods).toEqual(
      expect.arrayContaining(["enhanced-vitality", "calculated-redirection", "metal-fiber"]),
    );
    expect(best!.configuration.slots[0]!.modId).toBe("primed-regen");
    expect(best!.score).toBeGreaterThanOrEqual(90);
  });

  it("puts loot and healing precepts first for support, and uses each companion's own", () => {
    const [helios] = make("helios-prime", "support");
    const result = calculateCompanionBuild(
      { ...start("helios-prime"), configuration: helios!.configuration },
      catalog,
    );
    expect(result.precepts[0]!.modId).toBe("vacuum");
    expect(modsOf(helios!.configuration)).toEqual(expect.arrayContaining(["guardian", "medi-ray"]));

    const [smeeta] = make("smeeta-kavat", "support");
    expect(modsOf(smeeta!.configuration)).toEqual(expect.arrayContaining(["fetch", "charm"]));
    expect(modsOf(smeeta!.configuration)).not.toContain("vacuum");
  });

  it("fills slots the goal has no use for with the other goal's picks", () => {
    const [best] = make("helios-prime", "survival");
    expect(modsOf(best!.configuration)).toContain("vacuum");
  });

  it("chooses a MOA's parts only when asked, and keeps its gilding", () => {
    const kept = make("para-moa", "survival");
    expect(kept.every((b) => b.changedParts.length === 0)).toBe(true);
    const [chosen] = make("para-moa", "survival", { chooseParts: true });
    expect(chosen!.changedParts).toContain("core");
    expect(chosen!.configuration.modular).toMatchObject({ gilded: true, core: "lehan-core" });
  });

  it("uses no Forma on an ungilded MOA", () => {
    const modular = start("para-moa").configuration.modular!;
    const made = make("para-moa", "support", {}, { modular: { ...modular, gilded: false } });
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((b) => b.forma === 0)).toBe(true);
  });

  it("keeps the player's mods when asked", () => {
    const config = start("carrier-prime").configuration;
    config.slots[0] = { slotId: "mod-1", modId: "looter", rank: 5 };
    const made = make("carrier-prime", "support", { keepMods: true }, { slots: config.slots });
    for (const b of made) {
      expect(modsOf(b.configuration)).toContain("looter");
      expect(b.added).not.toContain("looter");
    }
  });

  it("makes the same builds every time", () => {
    expect(make("hec-hound", "support", { chooseParts: true })).toEqual(
      make("hec-hound", "support", { chooseParts: true }),
    );
  });
});
