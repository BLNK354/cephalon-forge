import { describe, expect, it } from "vitest";
import { weaponArcanes, weaponParts, weaponMods, weapons } from "@cephalon-forge/game-data";
import { RIVEN_MOD_ID, WEAPON_GOALS, type BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  COMMUNITY_RULES,
  countPlayerWeaponBuilds,
  createWeaponConfiguration,
  makeWeaponBuilds,
  NOT_IN_GAME_MOD_IDS,
  playerMods,
  scoreWeaponGoals,
  WEAPON_ARCANE_PICKS,
  WEAPON_GOAL_RULES,
  type CountableWeaponBuild,
  type WeaponCatalog,
  type WeaponGoalStats,
} from "../src";

const catalog: WeaponCatalog = {
  weapons: new Map(weapons.map((w) => [w.id, w])),
  weaponMods: new Map(weaponMods.map((m) => [m.id, m])),
  weaponArcanes: new Map(weaponArcanes.map((a) => [a.id, a])),
  weaponParts: new Map(weaponParts.map((p) => [p.id, p])),
};

function input(weaponId: string, change?: (c: BuildConfiguration) => BuildConfiguration) {
  const base = {
    ...createWeaponConfiguration(catalog.weapons.get(weaponId)!),
    orokinReactor: true,
  };
  return { weaponId, gameDataVersion: "test", configuration: change ? change(base) : base };
}

const modsIn = (c: BuildConfiguration) => c.slots.map((s) => s.modId).filter(Boolean);

describe("weapon goal scores", () => {
  it("gives every goal 100 points in all", () => {
    for (const goal of Object.keys(WEAPON_GOALS) as (keyof typeof WEAPON_GOALS)[]) {
      for (const kind of ["gun", "melee"] as const) {
        const parts = Object.values(WEAPON_GOAL_RULES[goal][kind].measures);
        expect(parts.reduce((sum, p) => sum + p.points, 0)).toBe(100);
      }
    }
  });

  it("scores an unmodded weapon 0, and a score is the sum of its parts", () => {
    const empty = scoreWeaponGoals(input("soma-prime"), catalog)!;
    for (const s of empty.scores) expect(s.score).toBe(0);
    const [made] = makeWeaponBuilds(input("soma-prime"), catalog, "sustained", { maxForma: 4 });
    const scores = scoreWeaponGoals(
      input("soma-prime", () => made!.configuration),
      catalog,
    )!;
    for (const s of scores.scores) {
      expect(s.score).toBe(s.parts.reduce((sum, p) => sum + p.points, 0));
    }
    expect(scores.scores.find((s) => s.goal === "sustained")!.score).toBe(made!.score);
  });

  it("uses a 5x combo for melee scores", () => {
    expect(scoreWeaponGoals(input("nikana-prime"), catalog)!.combo).toBe(5);
    expect(scoreWeaponGoals(input("soma-prime"), catalog)!.combo).toBeNull();
  });
});

describe("mods players can have", () => {
  it("leaves out Expert copies and the internal Pressure Point", () => {
    const list = playerMods(weaponMods);
    expect(list.some((m) => m.id === "split-chamber")).toBe(true);
    expect(list.some((m) => m.id === "split-chamber-expert")).toBe(false);
    for (const id of NOT_IN_GAME_MOD_IDS) expect(list.some((m) => m.id === id)).toBe(false);
    expect(list.filter((m) => m.name === "Pressure Point")).toHaveLength(1);
  });
});

describe("weapon build maker", () => {
  it("makes valid, full builds within the Forma limit, best first", () => {
    const made = makeWeaponBuilds(input("soma-prime"), catalog, "critical", { maxForma: 4 });
    expect(made.length).toBeGreaterThan(0);
    for (const b of made) {
      const r = calculateWeaponBuild(
        { ...input("soma-prime"), configuration: b.configuration },
        catalog,
      );
      expect(r.valid).toBe(true);
      expect(b.forma).toBeLessThanOrEqual(4);
    }
    // The best one fills every mod slot; with less Forma, fewer mods fit.
    expect(
      made[0]!.configuration.slots.filter((s) => s.slotId.startsWith("mod-") && !s.modId),
    ).toEqual([]);
    expect(made.map((b) => b.score)).toEqual([...made.map((b) => b.score)].sort((a, b) => b - a));
    expect(made[0]!.score).toBeGreaterThan(80);
    expect(modsIn(made[0]!.configuration)).toContain("vital-sense");
  });

  it("makes the same builds every time", () => {
    const a = makeWeaponBuilds(input("lex-prime"), catalog, "status", { maxForma: 2 });
    const b = makeWeaponBuilds(input("lex-prime"), catalog, "status", { maxForma: 2 });
    expect(a).toEqual(b);
  });

  it("uses no Forma when none is allowed", () => {
    const made = makeWeaponBuilds(input("hek"), catalog, "sustained", { maxForma: 0 });
    expect(made).toHaveLength(1);
    expect(made[0]!.forma).toBe(0);
    expect(made[0]!.configuration.slots.some((s) => s.polarityOverride)).toBe(false);
  });

  it("leaves out mods the player doesn't have, and puts in mods asked for", () => {
    const exclude = new Set(["serration", "split-chamber"]);
    const made = makeWeaponBuilds(input("soma-prime"), catalog, "burst", {
      maxForma: 4,
      exclude,
      include: ["tainted-mag"],
    });
    for (const b of made) {
      expect(modsIn(b.configuration)).not.toContain("serration");
      expect(modsIn(b.configuration)).not.toContain("split-chamber");
      expect(modsIn(b.configuration)).toContain("tainted-mag");
    }
  });

  it("keeps the player's mods when asked", () => {
    const keep = input("soma-prime", (c) => ({
      ...c,
      slots: c.slots.map((s) =>
        s.slotId === "mod-3" ? { ...s, modId: "hammer-shot", rank: 3 } : s,
      ),
    }));
    const [b] = makeWeaponBuilds(keep, catalog, "critical", { maxForma: 4, keepMods: true });
    expect(b!.configuration.slots.find((s) => s.modId === "hammer-shot")?.rank).toBe(3);
    expect(b!.added).not.toContain("hammer-shot");
  });

  it("gives melee builds the stance with the most capacity", () => {
    const [b] = makeWeaponBuilds(input("nikana-prime"), catalog, "sustained", { maxForma: 3 });
    const stance = b!.configuration.slots.find((s) => s.slotId === "stance")!;
    expect(catalog.weaponMods.get(stance.modId!)?.category).toBe("stance");
  });

  it("uses the player's Riven when it helps", () => {
    const withRiven = input("soma-prime", (c) => ({
      ...c,
      riven: {
        polarity: "madurai",
        rank: 8,
        drain: 18,
        stats: [
          { statId: "criticalChance", value: 180 },
          { statId: "criticalDamage", value: 110 },
          { statId: "multishot", value: 100 },
        ],
      },
    }));
    const [b] = makeWeaponBuilds(withRiven, catalog, "critical", { maxForma: 4 });
    expect(modsIn(b!.configuration)).toContain(RIVEN_MOD_ID);
    expect(b!.added).toContain(RIVEN_MOD_ID);
    expect(b!.configuration.riven).toEqual(withRiven.configuration.riven);
  });

  it("adds this site's arcane pick for the goal", () => {
    const [b] = makeWeaponBuilds(input("soma-prime"), catalog, "sustained", {
      maxForma: 2,
      arcanes: true,
    });
    expect(b!.addedArcanes).toEqual(["primary-merciless"]);
    expect(b!.configuration.arcanes[0]).toMatchObject({ arcaneId: "primary-merciless" });
  });

  it("only picks arcanes that exist and fit their weapon kind", () => {
    const sample = { primary: "soma-prime", secondary: "lex-prime", melee: "nikana-prime" };
    for (const [slot, goals] of Object.entries(WEAPON_ARCANE_PICKS)) {
      const weapon = catalog.weapons.get(sample[slot as keyof typeof sample])!;
      for (const picks of Object.values(goals)) {
        for (const p of picks) {
          const arcane = catalog.weaponArcanes.get(p.id);
          expect(arcane, p.id).toBeDefined();
          expect(arcane!.slot).toBe(weapon.slot);
        }
      }
    }
  });
});

describe("learning from player weapon builds", () => {
  /** A made-up liked Soma Prime build with Serration, a Riven and an arcane. */
  const liked = (n: number, extra: Partial<CountableWeaponBuild> = {}): CountableWeaponBuild => {
    const base = input("soma-prime").configuration;
    const configuration: BuildConfiguration = {
      ...base,
      slots: base.slots.map((s) =>
        s.slotId === "mod-1"
          ? { ...s, modId: "serration", rank: 10 }
          : s.slotId === "mod-2"
            ? { ...s, modId: RIVEN_MOD_ID, rank: 8 }
            : s,
      ),
      riven: {
        polarity: "madurai",
        rank: 8,
        drain: 18,
        stats: [
          { statId: "criticalChance", value: 100 },
          { statId: "multishot", value: 80 },
        ],
      },
      arcanes: [{ slotId: "arcane-1", arcaneId: "primary-deadhead", rank: 5 }],
    };
    return {
      weaponId: "soma-prime",
      goal: "critical",
      authorId: `author-${n}`,
      likeCount: 5,
      picked: false,
      gameDataVersion: "test",
      configuration,
      ...extra,
    };
  };

  it("counts liked builds per weapon and goal, one per author, and never the Riven", () => {
    const { minBuilds, minAuthors, minLikes } = COMMUNITY_RULES;
    const builds = Array.from({ length: minBuilds }, (_, n) => liked(n % minAuthors));
    const [soma] = countPlayerWeaponBuilds(
      [...builds, liked(99, { likeCount: minLikes - 1 }), liked(98, { weaponId: "nope" })],
      catalog,
      "test",
    );
    const stats = soma!.goals.critical!;
    expect(soma!.weaponId).toBe("soma-prime");
    expect(stats).toMatchObject({ builds: minBuilds, authors: minAuthors, ready: true });
    expect(stats.mods).toEqual([{ id: "serration", share: 1 }]);
    expect(stats.arcanes).toEqual([{ id: "primary-deadhead", share: 1 }]);
    const few = countPlayerWeaponBuilds(builds.slice(0, 3), catalog, "test");
    expect(few[0]!.goals.critical!.ready).toBe(false);
  });

  it("makes builds with what players use, only when the counts are ready", () => {
    const players: WeaponGoalStats = {
      builds: 25,
      authors: 12,
      likes: 200,
      ready: true,
      mods: [{ id: "ammo-drum", share: 1 }],
      arcanes: [{ id: "primary-deadhead", share: 0.8 }],
    };
    const make = (stats: WeaponGoalStats) =>
      makeWeaponBuilds(input("soma-prime"), catalog, "sustained", {
        maxForma: 4,
        arcanes: true,
        players: stats,
      })[0]!;
    const withPlayers = make(players);
    expect(modsIn(withPlayers.configuration)).toContain("ammo-drum");
    expect(withPlayers.configuration.arcanes[0]!.arcaneId).toBe("primary-deadhead");
    expect(withPlayers.popular).toEqual({ "ammo-drum": 1, "primary-deadhead": 0.8 });

    const notReady = make({ ...players, ready: false });
    expect(modsIn(notReady.configuration)).not.toContain("ammo-drum");
    expect(notReady.popular).toEqual({});
  });
});
