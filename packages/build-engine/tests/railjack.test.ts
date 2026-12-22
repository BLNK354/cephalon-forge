import { describe, expect, it } from "vitest";
import {
  plexusMods,
  railjackArmaments,
  railjackComponents,
  railjacks,
} from "@cephalon-forge/game-data";
import type { BuildConfiguration, RailjackSetup } from "@cephalon-forge/shared";
import {
  calculateRailjackBuild,
  createRailjackConfiguration,
  parsePlexusLine,
  plexusSlotLayout,
  type RailjackCatalog,
} from "../src";

const catalog: RailjackCatalog = {
  railjacks: new Map(railjacks.map((r) => [r.id, r])),
  mods: new Map(plexusMods.map((m) => [m.id, m])),
  components: new Map(railjackComponents.map((c) => [c.id, c])),
  armaments: new Map(railjackArmaments.map((a) => [a.id, a])),
};
const railjack = catalog.railjacks.get("railjack")!;

type Mods = [slotId: string, modId: string, rank: number, polarity?: string][];

function build(
  mods: Mods = [],
  components: Partial<RailjackSetup["components"]> = {},
  armaments: Partial<RailjackSetup["armaments"]> = {},
): BuildConfiguration {
  const base = createRailjackConfiguration(railjack, catalog);
  return {
    ...base,
    slots: base.slots.map((s) => {
      const m = mods.find(([slotId]) => slotId === s.slotId);
      if (!m) return s;
      return {
        slotId: s.slotId,
        modId: m[1],
        rank: m[2],
        ...(m[3] ? { polarityOverride: m[3] } : {}),
      };
    }),
    railjack: {
      components: { ...base.railjack!.components, ...components },
      armaments: { ...base.railjack!.armaments, ...armaments },
    },
  };
}

const calc = (configuration: BuildConfiguration) =>
  calculateRailjackBuild({ railjackId: "railjack", configuration }, catalog);

describe("Railjack calculation", () => {
  it("lays out the Plexus: 8 integrated slots, the aura, and three each of Battle and Tactical", () => {
    const layout = plexusSlotLayout(railjack);
    expect(layout.map((s) => s.slotId)).toEqual([
      "mod-1",
      "mod-2",
      "mod-3",
      "mod-4",
      "mod-5",
      "mod-6",
      "mod-7",
      "mod-8",
      "aura",
      "battle-defensive",
      "battle-offensive",
      "battle-super",
      "tactical-defensive",
      "tactical-offensive",
      "tactical-super",
    ]);
    expect(layout.slice(0, 4).map((s) => s.defaultPolarity)).toEqual([
      "vazarin",
      "madurai",
      "naramon",
      null,
    ]);
  });

  it("starts from the Railjack's own stats", () => {
    const r = calc(build());
    expect(r.valid).toBe(true);
    expect(r.stats).toMatchObject({
      hull: 1050,
      armor: 650,
      shields: 1000,
      shieldRecharge: 50,
      shieldRechargeDelay: 5,
      speed: 150,
      boostMultiplier: 1.25,
      boostSpeed: 187.5,
      forgeCapacity: 200,
      abilityStrength: 1,
    });
    expect(r.capacity).toEqual({ total: 60, used: 0, remaining: 60 });
    // The Tunguska Cannon is always there.
    expect(r.armaments.map((a) => a.role)).toEqual(["artillery"]);
    expect(r.warnings.map((w) => w.code)).toEqual(["EMPTY_PLEXUS"]);
  });

  it("matches the Plating page's effective hull for Sigma Plating Mk III", () => {
    const r = calc(
      build([], { plating: { componentId: "sigma-plating-mk-3", values: [2450, 1625] } }),
    );
    expect(r.stats.effectiveHull).toBeCloseTo(15721, 0);
  });

  it("counts drain, the aura and plain mod bonuses on turrets and survival", () => {
    const r = calc(
      build(
        [
          ["mod-1", "section-density", 5], // Vazarin slot: mismatch, 15 → 19
          ["mod-2", "hyperstrike", 5], // Madurai slot: match, 15 → 8
          ["mod-4", "predator", 5], // no polarity: 11
          ["aura", "ironclad-matrix", 5], // no polarity: +7
        ],
        {},
        { pilot: "zetki-carcinnox-mk-iv" },
      ),
    );
    expect(r.valid).toBe(true);
    expect(r.slots.find((s) => s.slotId === "mod-1")?.drain).toBe(19);
    expect(r.slots.find((s) => s.slotId === "mod-2")?.drain).toBe(8);
    expect(r.capacity).toEqual({ total: 67, used: 38, remaining: 29 });
    expect(r.bonuses).toMatchObject({
      turretDamage: 0.75,
      turretCriticalChance: 0.5,
      turretCriticalDamage: 0.5,
      hullAndArmor: 0.225,
      shieldsAndRecharge: 0.255,
    });
    expect(r.stats.hull).toBeCloseTo(1050 * 1.225);
    expect(r.stats.shields).toBeCloseTo(1255);
    const pilot = r.armaments.find((a) => a.role === "pilot")!;
    // (325 Puncture + 439 Toxin) × 1.75, 16% × 1.5 critical chance, 2 × 1.5 multiplier, 15 a second.
    expect(pilot.hit).toBeCloseTo(1337);
    expect(pilot.criticalChance).toBeCloseTo(0.24);
    expect(pilot.criticalMultiplier).toBeCloseTo(3);
    expect(pilot.averageShot).toBeCloseTo(1337 * 1.48);
    expect(pilot.dps).toBeCloseTo(1337 * 1.48 * 15);
  });

  it("works out speed and boost from Engines, Conic Nozzle and Ion Burn", () => {
    const r = calc(
      build(
        [
          ["mod-1", "conic-nozzle", 5],
          ["mod-4", "ion-burn", 5],
        ],
        { engines: { componentId: "vidar-engines-mk-3", values: [60, 0.2] } },
      ),
    );
    expect(r.stats.speed).toBeCloseTo(210 * 1.255);
    expect(r.stats.boostMultiplier).toBeCloseTo(1.45 * 1.45);
    expect(r.stats.boostSpeed).toBeCloseTo(210 * 1.255 * 1.45 * 1.45);
  });

  it("counts Warhead, Overloader and Ripload on ordnance", () => {
    const r = calc(
      build(
        [
          ["mod-2", "warhead", 10],
          ["mod-3", "overloader", 3],
          ["mod-4", "ripload", 5],
        ],
        {},
        { ordnance: "tycho-seeker-mk-iii" },
      ),
    );
    const ordnance = r.armaments.find((a) => a.role === "ordnance")!;
    expect(ordnance.hit).toBeCloseTo(39168 * 2);
    expect(ordnance.averageShot).toBeCloseTo(39168 * 2 * 1.5);
    expect(ordnance.ammo).toBe(46);
    expect(ordnance.reloadTime).toBeCloseTo(2.9);
    expect(ordnance.dps).toBeNull();
  });

  it("shows conditional lines as text without counting them", () => {
    const r = calc(build([["aura", "onslaught-matrix", 5]]));
    const aura = r.slots.find((s) => s.slotId === "aura")!;
    expect(aura.lines.length).toBeGreaterThan(0);
    expect(aura.lines.every((l) => !l.counted)).toBe(true);
    expect(r.bonuses.turretDamage).toBe(0);
    expect(parsePlexusLine("+15% Turret Damage while 100% Hull")).toBeNull();
    expect(parsePlexusLine("x1.27 Turret Damage vs Corpus")).toBeNull();
    expect(parsePlexusLine("-42% Ordnance Reload Time")).toEqual({
      stat: "ordnanceReload",
      value: -0.42,
    });
  });

  it("puts Battle and Tactical mods only in their own type of slot, at no capacity", () => {
    const ok = calc(
      build([
        ["battle-super", "void-hole", 10],
        ["tactical-defensive", "form-up", 0],
      ]),
    );
    expect(ok.valid).toBe(true);
    expect(ok.capacity.used).toBe(0);
    const wrong = calc(
      build([
        ["battle-defensive", "void-hole", 0],
        ["aura", "hyperstrike", 0],
        ["mod-1", "ironclad-matrix", 0],
      ]),
    );
    expect(wrong.errors.map((e) => [e.code, e.slotId])).toEqual([
      ["WRONG_SLOT", "mod-1"],
      ["WRONG_SLOT", "aura"],
      ["WRONG_SLOT", "battle-defensive"],
    ]);
  });

  it("refuses duplicates, ranks past the max, too much drain and polarity on Battle slots", () => {
    const r = calc(
      build([
        ["mod-1", "hyperstrike", 5],
        ["mod-2", "hyperstrike", 5],
        ["mod-3", "predator", 9],
        ["mod-4", "section-density", 5],
        ["mod-5", "warhead", 10],
        ["mod-6", "forward-artillery", 10],
        ["battle-super", "void-hole", 0, "madurai"],
      ]),
    );
    const codes = r.errors.map((e) => e.code);
    expect(codes).toContain("DUPLICATE_MOD");
    expect(codes).toContain("RANK_TOO_HIGH");
    expect(codes).toContain("OVER_CAPACITY");
    expect(codes).toContain("NO_POLARITY");
  });

  it("counts Forma for polarities the Plexus doesn't come with", () => {
    const r = calc(build([["mod-5", "hyperstrike", 5, "madurai"]]));
    expect(r.forma.total).toBe(1);
    expect(r.slots.find((s) => s.slotId === "mod-5")?.drain).toBe(8);
  });

  it("keeps typed-in component stats inside their range", () => {
    const r = calc(
      build([], {
        shieldArray: { componentId: "lavan-shield-array-mk-3", values: [2100, 0.3, 3] },
      }),
    );
    expect(r.errors.map((e) => e.code)).toEqual(["COMPONENT_RANGE"]);
    expect(r.stats.shields).toBe(2000);
    expect(r.stats.shieldRechargeDelay).toBe(2);
    const wrongKind = calc(
      build([], { engines: { componentId: "zetki-plating-mk-3", values: [3600, 2350] } }),
    );
    expect(wrongKind.errors.map((e) => e.code)).toContain("WRONG_COMPONENT");
  });

  it("puts turrets and ordnance only in their own slots", () => {
    const r = calc(build([], {}, { pilot: "tycho-seeker-mk-iii", ordnance: "apoc-mk-iii" }));
    expect(r.errors.map((e) => e.code)).toEqual(["WRONG_ARMAMENT", "WRONG_ARMAMENT"]);
  });
});
