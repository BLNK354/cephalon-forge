import { describe, expect, it } from "vitest";
import {
  calculateBuild,
  countForma,
  createConfiguration,
  modFamily,
  setMod,
  setPolarity,
  setRank,
  setReactor,
  slotLayout,
} from "../src";
import { catalog, mod, warframe } from "./fixtures";

const frame = warframe();
const jade = warframe({
  id: "jade",
  name: "Jade",
  polarities: { aura: ["aura", "vazarin"], exilus: null, normal: ["naramon"] },
});
const noAura = warframe({
  id: "noaura",
  name: "Noaura",
  polarities: { aura: [], exilus: null, normal: [] },
});
const other = warframe({ id: "other", name: "Other" });

const intensify = mod({ id: "intensify", name: "Intensify", baseDrain: 6, maxRank: 5 });
const primedIntensify = mod({ id: "primed-intensify", name: "Primed Intensify", baseDrain: 6 });
const vitality = mod({
  id: "vitality",
  name: "Vitality",
  polarity: "vazarin",
  baseDrain: 2,
  maxRank: 10,
});
const umbralVitality = mod({ id: "umbral-vitality", name: "Umbral Vitality", polarity: "umbra" });
const steelCharge = mod({
  id: "steel-charge",
  name: "Steel Charge",
  baseDrain: -4,
  compatibility: { kind: "aura" },
});
const rush = mod({
  id: "rush",
  name: "Rush",
  polarity: "naramon",
  baseDrain: 2,
  sourceFlags: { isExilus: true, isUtility: true, isAugment: false, excludeFromCodex: false },
});
const augment = mod({
  id: "augment",
  name: "Augment",
  compatibility: { kind: "warframe-specific", warframeIds: ["testframe"] },
});
const conclave = mod({ id: "conclave", name: "Conclave Mod", sourceVariant: "pvp" });
const heavy = mod({ id: "heavy", name: "Heavy", baseDrain: 16, maxRank: 10 });

const cat = catalog(
  [frame, jade, noAura, other],
  [
    intensify,
    primedIntensify,
    vitality,
    umbralVitality,
    steelCharge,
    rush,
    augment,
    conclave,
    heavy,
  ],
);

function run(config = createConfiguration(frame), warframeId = frame.id) {
  return calculateBuild({ warframeId, gameDataVersion: "v1", configuration: config }, cat);
}

describe("slot layout", () => {
  it("has one aura, one Exilus and 8 normal slots", () => {
    const kinds = slotLayout(frame).map((s) => s.kind);
    expect(kinds.filter((k) => k === "aura")).toHaveLength(1);
    expect(kinds.filter((k) => k === "exilus")).toHaveLength(1);
    expect(kinds.filter((k) => k === "normal")).toHaveLength(8);
  });

  it("gives Jade two aura slots, the first Universal", () => {
    const auras = slotLayout(jade).filter((s) => s.kind === "aura");
    expect(auras.map((s) => s.defaultPolarity)).toEqual(["universal", "vazarin"]);
  });

  it("gives a Warframe without a listed aura polarity one unpolarized aura slot", () => {
    const auras = slotLayout(noAura).filter((s) => s.kind === "aura");
    expect(auras).toEqual([expect.objectContaining({ slotId: "aura-1", defaultPolarity: null })]);
  });

  it("places pre-installed polarities on the first normal slots", () => {
    const normal = slotLayout(frame).filter((s) => s.kind === "normal");
    expect(normal.map((s) => s.defaultPolarity)).toEqual([
      "vazarin",
      "naramon",
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe("capacity", () => {
  it("is 60 with a Reactor and 30 without, on an empty build", () => {
    expect(run().capacity).toMatchObject({ maximum: 60, used: 0, remaining: 60 });
    expect(run(setReactor(createConfiguration(frame), false)).capacity.maximum).toBe(30);
  });

  it("adds aura capacity and subtracts mod drain", () => {
    let c = createConfiguration(frame);
    c = setMod(c, "aura-1", "steel-charge", 5); // matching madurai: +18
    c = setMod(c, "mod-3", "intensify", 5); // no polarity: 11
    c = setMod(c, "mod-1", "vitality", 10); // matching vazarin: ceil(12/2) = 6
    const r = run(c);
    expect(r.capacity).toEqual({ base: 60, auraBonus: 18, maximum: 78, used: 17, remaining: 61 });
    expect(r.valid).toBe(true);
  });

  it("matches the wiki's 78 maximum for a Reactor + matching max Steel Charge", () => {
    const c = setMod(createConfiguration(frame), "aura-1", "steel-charge", 5);
    expect(run(c).capacity.maximum).toBe(78);
  });

  it("errors when drain exceeds capacity", () => {
    let c = setReactor(createConfiguration(frame), false);
    c = setMod(c, "mod-3", "heavy", 10); // 26
    c = setMod(c, "mod-4", "intensify", 5); // 11 → 37 > 30
    const r = run(c);
    expect(r.valid).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain("CAPACITY_EXCEEDED");
    expect(r.capacity.remaining).toBe(-7);
  });
});

describe("validation", () => {
  const codes = (c: ReturnType<typeof createConfiguration>, id?: string) =>
    run(c, id).errors.map((e) => e.code);

  it("rejects an unknown Warframe", () => {
    expect(codes(createConfiguration(frame), "nope")).toEqual(["UNKNOWN_WARFRAME"]);
  });

  it("rejects unknown mods and slots", () => {
    expect(codes(setMod(createConfiguration(frame), "mod-1", "ghost", 0))).toContain("UNKNOWN_MOD");
    expect(codes(setMod(createConfiguration(frame), "mod-9", "intensify", 0))).toContain(
      "INVALID_SLOT",
    );
  });

  it("rejects ranks outside 0..maxRank", () => {
    expect(codes(setMod(createConfiguration(frame), "mod-1", "intensify", 6))).toContain(
      "INVALID_RANK",
    );
    expect(
      codes(setRank(setMod(createConfiguration(frame), "mod-1", "intensify", 0), "mod-1", -1)),
    ).toContain("INVALID_RANK");
  });

  it("keeps aura mods in aura slots and others out", () => {
    expect(codes(setMod(createConfiguration(frame), "mod-1", "steel-charge", 0))).toContain(
      "INCOMPATIBLE_SLOT",
    );
    expect(codes(setMod(createConfiguration(frame), "aura-1", "intensify", 0))).toContain(
      "INCOMPATIBLE_SLOT",
    );
  });

  it("only allows Exilus-compatible mods in the Exilus slot", () => {
    expect(codes(setMod(createConfiguration(frame), "exilus", "intensify", 0))).toContain(
      "INCOMPATIBLE_SLOT",
    );
    expect(run(setMod(createConfiguration(frame), "exilus", "rush", 5)).valid).toBe(true);
  });

  it("allows Exilus mods in normal slots too", () => {
    expect(run(setMod(createConfiguration(frame), "mod-5", "rush", 5)).valid).toBe(true);
  });

  it("restricts Warframe-specific mods to their Warframe", () => {
    expect(run(setMod(createConfiguration(frame), "mod-1", "augment", 0)).valid).toBe(true);
    expect(codes(setMod(createConfiguration(other), "mod-1", "augment", 0), "other")).toContain(
      "WRONG_WARFRAME",
    );
  });

  it("rejects Conclave mods", () => {
    expect(codes(setMod(createConfiguration(frame), "mod-1", "conclave", 0))).toContain(
      "CONCLAVE_ONLY",
    );
  });

  it("rejects duplicates and variants of the same mod", () => {
    let c = setMod(createConfiguration(frame), "mod-1", "intensify", 0);
    expect(codes(setMod(c, "mod-2", "intensify", 0))).toContain("DUPLICATE_MOD");
    expect(codes(setMod(c, "mod-2", "primed-intensify", 0))).toContain("DUPLICATE_MOD");
    c = setMod(createConfiguration(frame), "mod-1", "vitality", 0);
    expect(codes(setMod(c, "mod-2", "umbral-vitality", 0))).toContain("DUPLICATE_MOD");
  });

  it("rejects Umbra polarity on aura and Exilus slots and unknown polarities", () => {
    expect(codes(setPolarity(createConfiguration(frame), "exilus", "umbra"))).toContain(
      "INVALID_POLARITY",
    );
    expect(codes(setPolarity(createConfiguration(frame), "aura-1", "umbra"))).toContain(
      "INVALID_POLARITY",
    );
    expect(codes(setPolarity(createConfiguration(frame), "mod-1", "sparkles"))).toContain(
      "INVALID_POLARITY",
    );
  });

  it("warns, rather than errors, when an unverified rule was used", () => {
    const c = setMod(
      setPolarity(createConfiguration(frame), "mod-3", "umbra"),
      "mod-3",
      "intensify",
      5,
    );
    const r = run(c);
    expect(r.valid).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain("UNVERIFIED_RULE");
    expect(r.rules.find((x) => x.ruleId === "umbra-cross-polarity")?.status).toBe("unverified");
  });
});

describe("Forma", () => {
  it("counts nothing for default polarities", () => {
    expect(run().forma.total).toBe(0);
  });

  it("counts one Forma per new polarity, by kind", () => {
    let c = createConfiguration(frame);
    c = setPolarity(c, "mod-3", "madurai");
    c = setPolarity(c, "mod-4", "umbra");
    c = setPolarity(c, "mod-5", "universal");
    expect(run(c).forma).toEqual({ forma: 1, "umbra-forma": 1, "omni-forma": 1, total: 3 });
  });

  it("doesn't charge for moving an existing polarity to another slot", () => {
    // Swap vazarin from mod-1 to mod-6: same multiset, no Forma.
    let c = setPolarity(createConfiguration(frame), "mod-6", "vazarin");
    c = setPolarity(c, "mod-1", "zenurik");
    expect(run(c).forma).toMatchObject({ forma: 1, total: 1 });
    expect(countForma(["vazarin", null], [null, "vazarin"]).total).toBe(0);
  });

  it("restores the default polarity with null", () => {
    const c = setPolarity(
      setPolarity(createConfiguration(frame), "mod-3", "madurai"),
      "mod-3",
      null,
    );
    expect(run(c).forma.total).toBe(0);
  });
});

describe("mod families", () => {
  it("strips variant prefixes", () => {
    expect(modFamily({ name: "Primed Flow" })).toBe(modFamily({ name: "Flow" }));
    expect(modFamily({ name: "Archon Flow" })).toBe("flow");
    expect(modFamily({ name: "Umbral Vitality" })).toBe("vitality");
    expect(modFamily({ name: "Streamline" })).not.toBe(modFamily({ name: "Flow" }));
  });
});
