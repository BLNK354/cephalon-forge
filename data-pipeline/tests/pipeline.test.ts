import { describe, expect, it } from "vitest";
import { ARCHON_SHARDS } from "../src/authored/shards";
import { buildCatalog } from "../src/build-catalog";
import { checkCatalog, type Catalog } from "../src/checks";
import { diffCatalogs } from "../src/diff";
import { IssueLog } from "../src/issues";
import { sourceVariantOf } from "../src/normalize/mods";
import { slugify, stripGameMarkup } from "../src/text";

// Synthetic fixtures. Names and numbers are made up and only exercise the code.
const ability = (n: string) => ({
  uniqueName: `/Lotus/Powersuits/Test/${n}`,
  name: n,
  description: `<DT_FIRE_COLOR>Burns things.<br>Twice.`,
});
const frame = (overrides: Record<string, unknown>) => ({
  uniqueName: "/Lotus/Powersuits/Test/Testframe",
  name: "Testframe",
  health: 100,
  shield: 100,
  armor: 100,
  power: 100,
  sprintSpeed: 1,
  masteryReq: 0,
  productCategory: "Suits",
  type: "Warframe",
  isPrime: false,
  aura: "madurai",
  polarities: ["naramon"],
  abilities: [ability("Alpha"), ability("Beta")],
  ...overrides,
});
const mod = (overrides: Record<string, unknown>) => ({
  uniqueName: "/Lotus/Upgrades/Mods/Warframe/TestMod",
  name: "Test Mod",
  type: "Warframe Mod",
  polarity: "madurai",
  rarity: "Common",
  baseDrain: 4,
  fusionLimit: 1,
  compatName: "WARFRAME",
  levelStats: [{ stats: ["+1%"] }, { stats: ["+2%"] }],
  ...overrides,
});

const rawWarframes = [
  frame({}),
  frame({
    uniqueName: "/Lotus/Powersuits/Test/TestframePrime",
    name: "Testframe Prime",
    isPrime: true,
    aura: ["aura", "vazarin"],
  }),
  frame({
    uniqueName: "/Lotus/Powersuits/Test/Mech",
    name: "Testmech",
    productCategory: "MechSuits",
    type: "Necramech",
  }),
];

function build(mods: unknown[] = [], arcanes: unknown[] = []) {
  const log = new IssueLog();
  const result = buildCatalog({ warframes: rawWarframes, mods, arcanes }, "fixture", log);
  return { ...result, log };
}

describe("text helpers", () => {
  it("slugifies names into stable ids", () => {
    expect(slugify("Saryn Prime")).toBe("saryn-prime");
    expect(slugify("Orion & Sirius")).toBe("orion-and-sirius");
    expect(slugify("Thief's Wit")).toBe("thiefs-wit");
  });

  it("turns the source's literal \\n into a line break", () => {
    expect(stripGameMarkup("On Kill:\\n+5 Health")).toBe("On Kill:\n+5 Health");
  });

  it("strips game markup but keeps line breaks", () => {
    expect(stripGameMarkup("Deal <DT_FIRE_COLOR>Heat.<br>Gain <ENERGY>energy")).toBe(
      "Deal Heat.\nGain energy",
    );
  });
});

describe("normalizeWarframes", () => {
  it("keeps only playable Warframes; Necramechs become their own kind", () => {
    const { catalog, excluded } = build();
    expect(catalog.warframes.map((w) => w.id)).toEqual(["testframe", "testframe-prime"]);
    expect(excluded).toEqual([]);
    expect(catalog.necramechs.map((n) => n.id)).toEqual(["testmech"]);
  });

  it("records why other Warframes.json records were excluded", () => {
    const log = new IssueLog();
    const { excluded } = buildCatalog(
      {
        warframes: [frame({ name: "Testsuit", productCategory: "SpaceSuits", type: "Archwing" })],
        mods: [],
        arcanes: [],
      },
      "fixture",
      log,
    );
    expect(excluded).toEqual([expect.objectContaining({ name: "Testsuit" })]);
  });

  it("gives Necramechs their max rank stats and fits Necramech mods to every one", () => {
    const { catalog } = build([
      mod({
        uniqueName: "/Lotus/Upgrades/Mods/Necramech/TestVitality",
        name: "Necramech Test",
        type: "Necramech Mod",
        compatName: "Necramech",
      }),
    ]);
    const mech = catalog.necramechs[0]!;
    expect(mech.maxRank).toBe(40);
    expect(mech.rank30Stats).toEqual({ health: 1100, shield: 300, energy: 150 });
    expect(catalog.necramechMods.map((m) => [m.id, m.compatibility])).toEqual([
      ["necramech-test", { kind: "rule", archwingIds: null }],
    ]);
    // Necramech mods aren't Warframe mods.
    expect(catalog.mods.map((m) => m.id)).not.toContain("necramech-test");
  });

  it("groups variants into one family and detects prime", () => {
    const { catalog } = build();
    const prime = catalog.warframes.find((w) => w.id === "testframe-prime")!;
    expect(prime.familyId).toBe("testframe");
    expect(prime.variant).toBe("prime");
  });

  it("dedupes abilities shared between variants", () => {
    const { catalog } = build();
    expect(catalog.abilities.map((a) => a.id)).toEqual(["alpha", "beta"]);
    expect(catalog.abilities[0]!.description).toBe("Burns things.\nTwice.");
  });

  it("keeps odd source polarity data and warns instead of guessing", () => {
    const { catalog, log } = build();
    const prime = catalog.warframes.find((w) => w.id === "testframe-prime")!;
    expect(prime.polarities.aura).toEqual(["aura", "vazarin"]);
    expect(log.items.map((i) => i.code)).toContain("MULTIPLE_AURA_POLARITIES");
  });
});

describe("normalizeMods", () => {
  it("only suffixes ids when names actually clash", () => {
    const { catalog } = build([
      mod({}),
      mod({ uniqueName: "/Lotus/Upgrades/Mods/Warframe/Beginner/TestModBeginner" }),
      mod({ uniqueName: "/Lotus/Upgrades/Mods/Warframe/Expert/Unique", name: "Primed Thing" }),
    ]);
    expect(catalog.mods.map((m) => m.id).sort()).toEqual([
      "primed-thing",
      "test-mod",
      "test-mod-beginner",
    ]);
  });

  it("maps compatibility targets to Warframe ids", () => {
    const { catalog, log } = build([
      mod({ uniqueName: "/a/Aura", name: "Aura Mod", compatName: "AURA" }),
      mod({ uniqueName: "/a/Family", name: "Family Mod", compatName: "Testframe" }),
      mod({ uniqueName: "/a/Other", name: "Melee Mod", compatName: "Melee" }),
    ]);
    const byId = Object.fromEntries(catalog.mods.map((m) => [m.id, m.compatibility]));
    expect(byId["aura-mod"]).toEqual({ kind: "aura" });
    expect(byId["family-mod"]).toEqual({
      kind: "warframe-specific",
      warframeIds: ["testframe", "testframe-prime"],
    });
    expect(byId["melee-mod"]).toEqual({ kind: "unresolved", sourceTarget: "Melee" });
    expect(log.items.map((i) => i.code)).toContain("UNRESOLVED_MOD_TARGET");
  });

  it("ignores mods for other equipment", () => {
    const { catalog } = build([mod({ type: "Primary Mod" })]);
    expect(catalog.mods).toEqual([]);
  });

  it("tags source variants from the path, defaulting to other", () => {
    expect(sourceVariantOf("/Lotus/Upgrades/Mods/Warframe/AvatarAbilityStrengthMod")).toBe(
      "standard",
    );
    expect(sourceVariantOf("/Lotus/Upgrades/Mods/PvPMods/Warframe/X")).toBe("pvp");
    expect(sourceVariantOf("/Lotus/Upgrades/Mods/Warframe/Beginner/X")).toBe("beginner");
    expect(sourceVariantOf("/Lotus/Upgrades/Tau/Something")).toBe("other");
  });
});

describe("normalizeArcanes", () => {
  const arcane = (overrides: Record<string, unknown>) => ({
    uniqueName: "/Lotus/Upgrades/CosmeticEnhancers/Offensive/Test",
    name: "Arcane Test",
    type: "Warframe Arcane",
    rarity: "Rare",
    levelStats: [
      { stats: ["On Kill:\\n+1% Speed"] },
      { stats: ["On Kill:\\n+2% Speed\\n+1 Arcane Revive", "+1 Arcane Revive"] },
    ],
    ...overrides,
  });

  it("keeps Warframe arcanes and lists the extra revive once", () => {
    const { catalog } = build([], [arcane({}), arcane({ name: "Magus", type: "Operator Arcane" })]);
    expect(catalog.arcanes).toHaveLength(1);
    expect(catalog.arcanes[0]).toMatchObject({
      id: "arcane-test",
      maxRank: 1,
      rankDescriptions: [["On Kill:\n+1% Speed"], ["On Kill:\n+2% Speed", "+1 Arcane Revive"]],
    });
  });

  it("excludes unreleased arcanes and hidden helpers, and says so", () => {
    const { catalog, excluded, log } = build(
      [],
      [
        arcane({ name: "Arcane Unreleased", type: "Arcane" }),
        arcane({ name: "Arcane Helper", excludeFromCodex: true, levelStats: undefined }),
      ],
    );
    expect(catalog.arcanes).toEqual([]);
    expect(excluded.map((e) => e.name)).toEqual(
      expect.arrayContaining(["Arcane Unreleased", "Arcane Helper"]),
    );
    expect(log.errors).toEqual([]);
  });
});

describe("authored shards", () => {
  it("makes every Tauforged value 1.5x, except Topaz Health per kill (1 → 2)", () => {
    const numbers = (t: string) => (t.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    for (const regular of ARCHON_SHARDS.filter((s) => !s.tauforged)) {
      const tau = ARCHON_SHARDS.find((s) => s.color === regular.color && s.tauforged)!;
      regular.effects.forEach((e, i) => {
        const tauValues = numbers(tau.effects[i]!.text);
        numbers(e.text).forEach((n, j) => {
          // 500 is the Max Energy threshold, not a bonus.
          if (n === 500 || (e.id === "health-on-blast-kill" && n === 1)) return;
          expect(tauValues[j], `${tau.id} ${e.id}`).toBe(n * 1.5);
        });
      });
    }
  });
});

describe("raw schema guard", () => {
  it("fails loudly when the source changes a field type", () => {
    const log = new IssueLog();
    expect(() =>
      buildCatalog(
        { warframes: [frame({ health: "lots" })], mods: [], arcanes: [] },
        "fixture",
        log,
      ),
    ).toThrow();
  });
});

describe("checkCatalog", () => {
  it("reports duplicate ids and missing references as errors", () => {
    const { catalog } = build();
    const broken: Catalog = {
      ...catalog,
      warframes: [
        ...catalog.warframes,
        { ...catalog.warframes[0]!, abilityIds: ["does-not-exist"] },
      ],
    };
    const log = new IssueLog();
    checkCatalog(broken, log);
    const codes = log.errors.map((e) => e.code);
    expect(codes).toContain("DUPLICATE_ID");
    expect(codes).toContain("MISSING_REFERENCE");
  });
});

describe("diffCatalogs", () => {
  it("blocks a release that changes the id of an existing record", () => {
    const { catalog } = build();
    const renamed: Catalog = {
      ...catalog,
      warframes: catalog.warframes.map((w) => (w.id === "testframe" ? { ...w, id: "renamed" } : w)),
    };
    const log = new IssueLog();
    diffCatalogs({ version: "v1", catalog }, renamed, log);
    expect(log.errors.map((e) => e.code)).toContain("ID_CHANGED");
  });

  it("lists added, removed and changed records", () => {
    const { catalog } = build();
    const next: Catalog = {
      ...catalog,
      warframes: [{ ...catalog.warframes[0]!, description: "changed" }],
    };
    const diff = diffCatalogs({ version: "v1", catalog }, next, new IssueLog());
    expect(diff.sections.warframes).toEqual({
      added: [],
      removed: ["testframe-prime"],
      changed: ["testframe"],
    });
  });
});
