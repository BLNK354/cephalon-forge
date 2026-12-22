import { isMeleeSlot, type Weapon, type WeaponBuildGoal } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  createWeaponConfiguration,
  type WeaponCalculationResult,
  type WeaponCatalog,
  type WeaponEngineInput,
} from "./weapon";

/*
 * Weapon goal scores: how well a weapon build fits what it's for, out of 100.
 *
 * Each part compares the build with the same weapon unmodded, so a weapon is never scored on
 * what it brings by itself. The weights and targets are this site's own judgement, not game
 * data, in one table so they can be argued with and tuned. There are no enemies yet (V0.7),
 * so armour, health types and faction damage aren't seen.
 */

export type WeaponScoreMeasure =
  | "damagePerSecond"
  | "burst"
  | "averageShot"
  | "criticalChance"
  | "criticalMultiplier"
  | "statusChance"
  | "statusPerSecond"
  | "magazine"
  | "reload"
  | "attackSpeed"
  | "range";

/** How a measure counts: times the unmodded value, a chance, or metres added. */
type MeasureKind = "times" | "chance" | "metres";

const MEASURES: Record<WeaponScoreMeasure, { kind: MeasureKind; gun: string; melee: string }> = {
  damagePerSecond: {
    kind: "times",
    gun: "Sustained damage per second",
    melee: "Damage per second (hit × attack speed)",
  },
  burst: { kind: "times", gun: "Burst damage per second", melee: "Heavy attack" },
  averageShot: { kind: "times", gun: "Damage per shot", melee: "Damage per hit" },
  criticalChance: { kind: "chance", gun: "Critical chance", melee: "Critical chance" },
  criticalMultiplier: {
    kind: "times",
    gun: "Critical multiplier",
    melee: "Critical multiplier",
  },
  statusChance: { kind: "chance", gun: "Status chance", melee: "Status chance" },
  statusPerSecond: {
    kind: "times",
    gun: "Status effects per second",
    melee: "Status effects per second",
  },
  magazine: { kind: "times", gun: "Magazine", melee: "Magazine" },
  reload: { kind: "times", gun: "Reload speed", melee: "Reload speed" },
  attackSpeed: { kind: "times", gun: "Attack speed", melee: "Attack speed" },
  range: { kind: "metres", gun: "Range", melee: "Range" },
};

/**
 * Melee scores use this combo multiplier, so Blood Rush and Weeping Wounds count as they do in
 * a fight. This site's choice: a combo that's easy to hold.
 */
export const SCORE_COMBO = 5;

export interface WeaponGoalRule {
  /**
   * Points for each measure (100 in all) and the amount that earns all of them: times the
   * unmodded value, a chance (1 = 100%), or metres added.
   */
  measures: Partial<Record<WeaponScoreMeasure, { points: number; target: number }>>;
  notSeen: string;
}

const NO_ENEMIES = "enemy armour, health types and faction damage (enemies come in V0.7)";

export const WEAPON_GOAL_RULES: Record<
  WeaponBuildGoal,
  { gun: WeaponGoalRule; melee: WeaponGoalRule }
> = {
  // Targets sit near what strong builds reach with an Orokin Catalyst: guns about 50 to 110
  // times their unmodded sustained damage, and 100 to 250 times their burst.
  sustained: {
    gun: {
      measures: {
        damagePerSecond: { points: 70, target: 80 },
        statusPerSecond: { points: 15, target: 15 },
        magazine: { points: 15, target: 1.6 },
      },
      notSeen: `${NO_ENEMIES}, and ammo running out`,
    },
    melee: {
      measures: {
        damagePerSecond: { points: 75, target: 60 },
        statusPerSecond: { points: 15, target: 10 },
        range: { points: 10, target: 1.5 },
      },
      notSeen: `${NO_ENEMIES}, and stance combos`,
    },
  },
  burst: {
    gun: {
      measures: {
        burst: { points: 70, target: 200 },
        averageShot: { points: 30, target: 100 },
      },
      notSeen: NO_ENEMIES,
    },
    melee: {
      measures: {
        burst: { points: 70, target: 80 },
        averageShot: { points: 30, target: 50 },
      },
      notSeen: `${NO_ENEMIES}, and heavy attack wind-up`,
    },
  },
  critical: {
    gun: {
      measures: {
        criticalChance: { points: 40, target: 1 },
        criticalMultiplier: { points: 20, target: 2.5 },
        burst: { points: 40, target: 150 },
      },
      notSeen: `${NO_ENEMIES}, and weak points`,
    },
    melee: {
      measures: {
        criticalChance: { points: 40, target: 1.5 },
        criticalMultiplier: { points: 20, target: 2.5 },
        damagePerSecond: { points: 40, target: 60 },
      },
      notSeen: `${NO_ENEMIES}, and weak points`,
    },
  },
  status: {
    gun: {
      measures: {
        statusChance: { points: 40, target: 1 },
        statusPerSecond: { points: 40, target: 20 },
        burst: { points: 20, target: 50 },
      },
      notSeen: `${NO_ENEMIES}, and what each status effect does`,
    },
    melee: {
      measures: {
        statusChance: { points: 40, target: 1 },
        statusPerSecond: { points: 40, target: 10 },
        damagePerSecond: { points: 20, target: 20 },
      },
      notSeen: `${NO_ENEMIES}, and what each status effect does`,
    },
  },
  comfort: {
    gun: {
      measures: {
        magazine: { points: 35, target: 2 },
        reload: { points: 35, target: 1.8 },
        damagePerSecond: { points: 30, target: 40 },
      },
      notSeen: "ammo, recoil and zoom, which aren't calculated",
    },
    melee: {
      measures: {
        range: { points: 40, target: 2 },
        attackSpeed: { points: 30, target: 1.5 },
        damagePerSecond: { points: 30, target: 30 },
      },
      notSeen: "blocking and combo duration, which aren't calculated",
    },
  },
};

export interface WeaponScorePart {
  measure: WeaponScoreMeasure;
  label: string;
  points: number;
  maxPoints: number;
  kind: MeasureKind;
  /** Times the unmodded value, a chance, or metres added. */
  amount: number;
  /** The unmodded weapon's amount: 1 for "times", its own chance, 0 metres. */
  floor: number;
  target: number;
}

export interface WeaponGoalScore {
  goal: WeaponBuildGoal;
  /** 0 to 100: exactly the sum of the parts' points. */
  score: number;
  /** The same before rounding, so the build maker sees small gains. */
  exact: number;
  parts: WeaponScorePart[];
  notSeen: string;
}

/** A measure's raw value; null when the weapon doesn't have it (melee magazine). */
function raw(result: WeaponCalculationResult, id: WeaponScoreMeasure): number | null {
  const { stats, numbers, melee } = result;
  const isMelee = isMeleeSlot(result.equipment);
  switch (id) {
    case "damagePerSecond":
      return isMelee
        ? numbers.averageShot * stats.fireRate
        : (numbers.sustainedDps ?? numbers.burstDps);
    case "burst":
      return isMelee ? (melee?.heavyAttack?.averageHit ?? null) : numbers.burstDps;
    case "averageShot":
      return numbers.averageShot;
    case "criticalChance":
      return stats.criticalChance;
    case "criticalMultiplier":
      return stats.criticalMultiplier;
    case "statusChance":
      return stats.statusChance;
    case "statusPerSecond":
      return isMelee ? stats.statusChance * stats.fireRate : numbers.statusPerSecond;
    case "magazine":
      return stats.magazineSize;
    case "reload":
      // Faster is better, so this is the inverse of the reload time.
      return stats.reloadTime ? 1 / stats.reloadTime : null;
    case "attackSpeed":
      return stats.fireRate;
    case "range":
      return stats.range;
  }
}

function share(amount: number, floor: number, target: number): number {
  if (target <= floor) return amount >= target ? 1 : 0;
  return Math.min(1, Math.max(0, (amount - floor) / (target - floor)));
}

/** Scores a calculated build against the same weapon unmodded. */
export function scoreWeaponResult(
  result: WeaponCalculationResult,
  baseline: WeaponCalculationResult,
  goal: WeaponBuildGoal,
): WeaponGoalScore {
  const melee = isMeleeSlot(result.equipment);
  let exact = 0;
  const rule = WEAPON_GOAL_RULES[goal][melee ? "melee" : "gun"];
  const parts = (Object.keys(rule.measures) as WeaponScoreMeasure[]).map((id): WeaponScorePart => {
    const { points: maxPoints, target } = rule.measures[id]!;
    const { kind } = MEASURES[id];
    const now = raw(result, id);
    const before = raw(baseline, id);
    let amount = 0;
    let floor = 0;
    if (now !== null && before !== null) {
      if (kind === "times") {
        amount = before > 0 ? now / before : 1;
        floor = 1;
      } else if (kind === "chance") {
        amount = now;
        floor = before;
      } else {
        amount = now - before;
      }
    }
    amount = Math.round(amount * 10000) / 10000;
    exact += share(amount, floor, target) * maxPoints;
    return {
      measure: id,
      label: MEASURES[id][melee ? "melee" : "gun"],
      points: Math.round(share(amount, floor, target) * maxPoints),
      maxPoints,
      kind,
      amount,
      floor: Math.round(floor * 10000) / 10000,
      target,
    };
  });
  return {
    goal,
    score: parts.reduce((sum, p) => sum + p.points, 0),
    exact,
    parts,
    notSeen: rule.notSeen,
  };
}

/** The weapon with no mods, Forma or arcanes, as the scores compare against. */
export function weaponBaseline(
  weapon: Weapon,
  input: Pick<WeaponEngineInput, "gameDataVersion" | "heavyWeapon"> & {
    /** A Kitgun's or Zaw's parts: the baseline is the same weapon without mods. */
    configuration?: { weaponParts?: WeaponEngineInput["configuration"]["weaponParts"] };
  },
  catalog: WeaponCatalog,
): WeaponCalculationResult {
  const empty = createWeaponConfiguration(weapon);
  const parts = input.configuration?.weaponParts;
  return calculateWeaponBuild(
    {
      weaponId: weapon.id,
      gameDataVersion: input.gameDataVersion,
      ...(input.heavyWeapon ? { heavyWeapon: true } : {}),
      configuration: weapon.modular && parts ? { ...empty, weaponParts: parts } : empty,
      comboMultiplier: SCORE_COMBO,
    },
    catalog,
  );
}

export interface WeaponGoalScores {
  scores: WeaponGoalScore[];
  /** Effects of equipped items that no score includes. */
  uncounted: number;
  valid: boolean;
  /** The combo multiplier melee scores use. */
  combo: number | null;
}

/** A weapon build's score for every goal. */
export function scoreWeaponGoals(
  input: WeaponEngineInput,
  catalog: WeaponCatalog,
): WeaponGoalScores | null {
  const weapon = catalog.weapons.get(input.weaponId);
  if (!weapon) return null;
  const result = calculateWeaponBuild({ ...input, comboMultiplier: SCORE_COMBO }, catalog);
  const baseline = weaponBaseline(weapon, input, catalog);
  return {
    scores: (Object.keys(WEAPON_GOAL_RULES) as WeaponBuildGoal[]).map((goal) =>
      scoreWeaponResult(result, baseline, goal),
    ),
    uncounted: result.coverage.filter((c) => c.implementation !== "implemented").length,
    valid: result.valid,
    combo: weapon.slot === "melee" ? SCORE_COMBO : null, // arch-melee has no combo counter
  };
}
