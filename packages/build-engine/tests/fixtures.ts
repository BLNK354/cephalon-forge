import type { Mod, Warframe } from "@cephalon-forge/shared";
import type { EngineCatalog } from "../src";

/** Minimal mod with the fields the engine reads. Values are per-test. */
export function mod(overrides: Partial<Mod> & Pick<Mod, "id" | "name">): Mod {
  return {
    polarity: "madurai",
    rarity: "Common",
    baseDrain: 4,
    maxRank: 5,
    compatibility: { kind: "any-warframe" },
    sourceVariant: "standard",
    rankDescriptions: null,
    sourceFlags: { isExilus: false, isUtility: false, isAugment: false, excludeFromCodex: false },
    wikiUrl: null,
    source: { dataset: "fixture", uniqueName: `/fixture/${overrides.id}` },
    ...overrides,
  };
}

export function warframe(overrides: Partial<Warframe> = {}): Warframe {
  return {
    id: "testframe",
    name: "Testframe",
    familyId: "testframe",
    familyName: "Testframe",
    variant: "normal",
    description: "",
    passiveDescription: null,
    baseStats: { health: 100, shields: 100, armor: 100, energy: 100, sprintSpeed: 1 },
    masteryRequirement: 0,
    abilityIds: ["a"],
    polarities: { aura: ["madurai"], exilus: null, normal: ["vazarin", "naramon"] },
    isPrime: false,
    vaulted: null,
    releaseDate: null,
    introducedIn: null,
    wikiUrl: null,
    source: { dataset: "fixture", uniqueName: "/fixture/testframe" },
    ...overrides,
  };
}

export function catalog(frames: Warframe[], mods: Mod[]): EngineCatalog {
  return {
    warframes: new Map(frames.map((w) => [w.id, w])),
    mods: new Map(mods.map((m) => [m.id, m])),
    arcanes: new Map(),
    shards: new Map(),
  };
}
