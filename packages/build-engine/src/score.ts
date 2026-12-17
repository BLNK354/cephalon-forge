import type { BuildGoal } from "@cephalon-forge/shared";
import type { StatId } from "./effects";
import type { BuildCalculationResult } from "./types";

/*
 * Goal scores: how well a build's calculated stats fit what it's for, out of 100.
 *
 * The weights and targets below are this site's own judgement, not game data. They're one
 * table so they can be argued with and tuned in one place. Each goal also says what its
 * score can't see, because the engine doesn't calculate what abilities do.
 */

export type ScoreMeasure =
  | "abilityStrength"
  | "abilityDuration"
  | "abilityEfficiency"
  | "abilityRange"
  | "toughness"
  | "energy"
  | "sprintSpeed";

const MEASURE_LABELS: Record<ScoreMeasure, string> = {
  abilityStrength: "Ability Strength",
  abilityDuration: "Ability Duration",
  abilityEfficiency: "Ability Efficiency",
  abilityRange: "Ability Range",
  // Together, so a build can be tough in its own way without losing points for the others.
  toughness: "Health, Shields and Armor",
  energy: "Energy",
  sprintSpeed: "Sprint Speed",
};

/** Ability stats earn points from here up. 40% is as low as builds that give up a stat go. */
const ABILITY_FLOOR = 0.4;

/**
 * What a flat amount, like an Archon Shard's +150 Health, counts against. The data has no
 * rank 30 values, so these are round numbers near a typical Warframe's.
 */
const TYPICAL_BASE = { health: 300, shields: 300, armor: 300, energy: 200 };

export interface GoalRule {
  /** Points for each measure (100 in all), and the amount that earns every one of them. */
  measures: Partial<Record<ScoreMeasure, { points: number; target: number }>>;
  /** What matters for this goal but isn't calculated. */
  notSeen: string;
}

export const GOAL_RULES: Record<BuildGoal, GoalRule> = {
  general: {
    measures: {
      abilityStrength: { points: 25, target: 1.5 },
      abilityDuration: { points: 20, target: 1.5 },
      abilityEfficiency: { points: 15, target: 1.3 },
      abilityRange: { points: 15, target: 1.5 },
      toughness: { points: 15, target: 1 },
      energy: { points: 10, target: 1 },
    },
    notSeen: "which stats this Warframe's abilities use",
  },
  nuke: {
    measures: {
      abilityStrength: { points: 35, target: 2 },
      abilityRange: { points: 30, target: 2 },
      abilityEfficiency: { points: 15, target: 1.5 },
      abilityDuration: { points: 10, target: 1.3 },
      energy: { points: 10, target: 1 },
    },
    notSeen: "ability damage",
  },
  tank: {
    measures: {
      toughness: { points: 50, target: 2 },
      abilityStrength: { points: 20, target: 1.75 },
      abilityDuration: { points: 20, target: 1.5 },
      abilityEfficiency: { points: 10, target: 1.3 },
    },
    notSeen: "damage reduction and healing",
  },
  "ability-spam": {
    measures: {
      // 175% is where energy costs reach their 25% minimum.
      abilityEfficiency: { points: 40, target: 1.75 },
      energy: { points: 25, target: 1.5 },
      abilityDuration: { points: 15, target: 1.3 },
      abilityStrength: { points: 10, target: 1.5 },
      abilityRange: { points: 10, target: 1.5 },
    },
    notSeen: "energy gained while playing, and casting speed",
  },
  "weapon-platform": {
    measures: {
      abilityStrength: { points: 35, target: 2 },
      abilityDuration: { points: 35, target: 1.75 },
      toughness: { points: 15, target: 1.5 },
      abilityEfficiency: { points: 10, target: 1.3 },
      sprintSpeed: { points: 5, target: 0.3 },
    },
    notSeen: "weapon damage buffs",
  },
  support: {
    measures: {
      abilityRange: { points: 30, target: 1.75 },
      abilityDuration: { points: 30, target: 1.75 },
      abilityStrength: { points: 20, target: 1.5 },
      abilityEfficiency: { points: 10, target: 1.3 },
      energy: { points: 10, target: 1 },
    },
    notSeen: "what the abilities and auras do for the squad",
  },
  farming: {
    measures: {
      abilityRange: { points: 35, target: 2 },
      abilityDuration: { points: 30, target: 1.75 },
      abilityStrength: { points: 15, target: 1.5 },
      abilityEfficiency: { points: 10, target: 1.3 },
      toughness: { points: 10, target: 1 },
    },
    notSeen: "abilities and mods that add loot",
  },
  speed: {
    measures: {
      sprintSpeed: { points: 50, target: 0.5 },
      abilityStrength: { points: 20, target: 1.75 },
      abilityDuration: { points: 20, target: 1.5 },
      abilityEfficiency: { points: 10, target: 1.3 },
    },
    notSeen: "movement abilities and parkour bonuses",
  },
  endurance: {
    measures: {
      toughness: { points: 35, target: 2 },
      abilityDuration: { points: 20, target: 1.5 },
      abilityEfficiency: { points: 20, target: 1.5 },
      abilityStrength: { points: 15, target: 1.75 },
      energy: { points: 10, target: 1 },
    },
    notSeen: "damage reduction, healing, and energy gained while playing",
  },
};

export interface ScorePart {
  measure: ScoreMeasure;
  label: string;
  points: number;
  maxPoints: number;
  /** A fraction. Ability stats are totals (1.3 = 130%), the others bonuses (0.3 = +30%). */
  amount: number;
  target: number;
  kind: "total" | "bonus";
}

export interface GoalScore {
  goal: BuildGoal;
  /** 0 to 100: exactly the sum of the parts' points. */
  score: number;
  parts: ScorePart[];
  /** What a build with nothing equipped scores, since ability stats start at 100%. */
  emptyScore: number;
  notSeen: string;
}

const isAbility = (m: ScoreMeasure) => m.startsWith("ability");

function measure(result: BuildCalculationResult, id: ScoreMeasure): number {
  const line = (stat: StatId) => result.statLines.find((l) => l.statId === stat);
  const bonus = (stat: keyof typeof TYPICAL_BASE) =>
    (line(stat)?.bonus ?? 0) + (line(stat)?.flat ?? 0) / TYPICAL_BASE[stat];
  if (id === "toughness") return bonus("health") + bonus("shields") + bonus("armor");
  if (id === "energy") return bonus("energy");
  if (id === "sprintSpeed") return line("sprintSpeed")?.bonus ?? 0;
  return line(id)?.value ?? 1;
}

function pointsFor(id: ScoreMeasure, amount: number, points: number, target: number): number {
  const floor = isAbility(id) ? ABILITY_FLOOR : 0;
  const share = Math.min(1, Math.max(0, (amount - floor) / (target - floor)));
  return Math.round(share * points);
}

/** Scores what the build adds. The Warframe's own base values don't count. */
export function scoreBuild(
  result: BuildCalculationResult,
  goal: BuildGoal,
  /** Other weights and targets, like ones learned from players. Defaults to this site's. */
  rule: GoalRule = GOAL_RULES[goal],
): GoalScore {
  const { measures, notSeen } = rule;
  let emptyScore = 0;
  const parts = (Object.keys(measures) as ScoreMeasure[]).map((id): ScorePart => {
    const { points: maxPoints, target } = measures[id]!;
    const amount = Math.round(measure(result, id) * 10000) / 10000;
    emptyScore += pointsFor(id, isAbility(id) ? 1 : 0, maxPoints, target);
    return {
      measure: id,
      label: MEASURE_LABELS[id],
      points: pointsFor(id, amount, maxPoints, target),
      maxPoints,
      amount,
      target,
      kind: isAbility(id) ? "total" : "bonus",
    };
  });
  return { goal, score: parts.reduce((sum, p) => sum + p.points, 0), parts, emptyScore, notSeen };
}

/** A build's score for every goal, with what a reader needs to judge them. */
export interface GoalScores {
  scores: GoalScore[];
  /** Effects of equipped items that no score includes. */
  uncounted: number;
  valid: boolean;
}

export function scoreGoals(result: BuildCalculationResult): GoalScores {
  return {
    scores: (Object.keys(GOAL_RULES) as BuildGoal[]).map((goal) => scoreBuild(result, goal)),
    uncounted: result.coverage.filter((c) => c.implementation !== "implemented").length,
    valid: result.valid,
  };
}
