import { describe, expect, it } from "vitest";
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

function build(mods: unknown[] = []) {
  const log = new IssueLog();
  const result = buildCatalog({ warframes: rawWarframes, mods }, "fixture", log);
  return { ...result, log };
}

describe("text helpers", () => {
  it("slugifies names into stable ids", () => {
    expect(slugify("Saryn Prime")).toBe("saryn-prime");
    expect(slugify("Orion & Sirius")).toBe("orion-and-sirius");
    expect(slugify("Thief's Wit")).toBe("thiefs-wit");
  });

  it("strips game markup but keeps line breaks", () => {
    expect(stripGameMarkup("Deal <DT_FIRE_COLOR>Heat.<br>Gain <ENERGY>energy")).toBe(
      "Deal Heat.\nGain energy",
    );
  });
});

describe("normalizeWarframes", () => {
  it("keeps only playable Warframes and records why others were excluded", () => {
    const { catalog, excluded } = build();
    expect(catalog.warframes.map((w) => w.id)).toEqual(["testframe", "testframe-prime"]);
    expect(excluded).toEqual([expect.objectContaining({ name: "Testmech" })]);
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

describe("raw schema guard", () => {
  it("fails loudly when the source changes a field type", () => {
    const log = new IssueLog();
    expect(() =>
      buildCatalog({ warframes: [frame({ health: "lots" })], mods: [] }, "fixture", log),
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
