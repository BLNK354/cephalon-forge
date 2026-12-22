import type { Archwing, ArchwingMod, BuildConfiguration, Necramech } from "@cephalon-forge/shared";
import {
  calculateVehicleBuild,
  vehicleCatalog,
  vehicleSlotLayout,
  vehicleSlotProblem,
  type ArchwingCalculationResult,
  type ArchwingCatalog,
  type ArchwingEngineInput,
  type ArchwingStatId,
  type NecramechCatalog,
  type NecramechEngineInput,
  type VehicleCatalog,
  type VehicleEngineInput,
  type ScoredVehicleKind,
} from "./archwing";
import { modFamily } from "./families";
import { arrangeMods, type ArrangePick } from "./generate";
import { playerMods } from "./variants";

/*
 * The Archwing and Necramech build maker and its goal scores. Every point is calculated: the
 * stats are all the engine counts (augments and conditional effects aren't). Each measure
 * earns its points from no gain up to a target this site chose, near what the best mods
 * reach; past the target more doesn't score. The maker adds the mod that raises the score
 * most, swaps mods for better ones and spends Forma where it saves the most capacity, then
 * checks every build with calculateArchwingBuild.
 */

export const ARCHWING_GOALS = {
  survival: "Survival",
  abilities: "Abilities",
  speed: "Speed",
} as const;

export type ArchwingBuildGoal = keyof typeof ARCHWING_GOALS;

/** Necramech goals: no speed goal, as no Necramech mod changes its speed. */
export const NECRAMECH_GOALS = {
  survival: "Survival",
  abilities: "Abilities",
} as const;

export type NecramechBuildGoal = keyof typeof NECRAMECH_GOALS;

/** Every vehicle goal; a Necramech has only some of them. */
export type VehicleBuildGoal = ArchwingBuildGoal;

export const VEHICLE_GOALS: Record<ScoredVehicleKind, Partial<Record<VehicleBuildGoal, string>>> = {
  archwing: ARCHWING_GOALS,
  necramech: NECRAMECH_GOALS,
};

const goalsOf = (kind: ScoredVehicleKind) => Object.keys(VEHICLE_GOALS[kind]) as VehicleBuildGoal[];

type Measure =
  | "toughness"
  | "energy"
  | Exclude<
      ArchwingStatId,
      "health" | "shield" | "armor" | "boostSpeed" | "jumpHeight" | "jumpChargeTime"
    >;

interface MeasureRule {
  points: number;
  /** The value (times the Archwing with no mods) that earns every point. */
  target: number;
}

/**
 * Each goal's 100 points. Toughness is effective health (Health with Armor's damage
 * reduction, plus Shields); Enhanced Durability, Argon Plating and Energy Inversion at max
 * rank together give about 2.6× the bare Archwing. Primed Morphic Transformer is +55%
 * Strength, System Reroute +55% Efficiency (the cap is 75%), Energy Amplifier +60% Range,
 * Efficient Transferral +30% Duration, Auxiliary Power +100% Energy and Hyperion Thrusters
 * +27.5% Flight Speed.
 */
export const ARCHWING_GOAL_RULES: Record<
  ArchwingBuildGoal,
  Partial<Record<Measure, MeasureRule>>
> = {
  survival: {
    toughness: { points: 75, target: 2.5 },
    energy: { points: 10, target: 2 },
    abilityEfficiency: { points: 15, target: 1.5 },
  },
  abilities: {
    abilityStrength: { points: 30, target: 1.55 },
    abilityEfficiency: { points: 20, target: 1.55 },
    abilityRange: { points: 20, target: 1.6 },
    abilityDuration: { points: 15, target: 1.3 },
    energy: { points: 15, target: 2 },
  },
  speed: {
    speed: { points: 55, target: 1.275 },
    toughness: { points: 25, target: 2 },
    abilityEfficiency: { points: 10, target: 1.5 },
    energy: { points: 10, target: 2 },
  },
};

/**
 * Each Necramech goal's 100 points. Necramech Vitality, Steel Fiber and Redirection at max
 * rank give Bonewidow about 3.1× and Voidrig about 2.9× the bare Necramech's toughness.
 * Intensify, Streamline and Continuity are +30%, Stretch +45% and Flow +100% Energy.
 */
export const NECRAMECH_GOAL_RULES: Record<
  NecramechBuildGoal,
  Partial<Record<Measure, MeasureRule>>
> = {
  survival: {
    toughness: { points: 75, target: 2.9 },
    energy: { points: 10, target: 2 },
    abilityEfficiency: { points: 15, target: 1.3 },
  },
  abilities: {
    abilityStrength: { points: 30, target: 1.3 },
    abilityEfficiency: { points: 20, target: 1.3 },
    abilityRange: { points: 20, target: 1.45 },
    abilityDuration: { points: 15, target: 1.3 },
    energy: { points: 15, target: 2 },
  },
};

const GOAL_RULES: Record<
  ScoredVehicleKind,
  Partial<Record<VehicleBuildGoal, Partial<Record<Measure, MeasureRule>>>>
> = {
  archwing: ARCHWING_GOAL_RULES,
  necramech: NECRAMECH_GOAL_RULES,
};

const MEASURE_LABELS: Record<Measure, string> = {
  toughness: "Health, Shields and Armor",
  energy: "Energy",
  speed: "Speed",
  abilityStrength: "Ability Strength",
  abilityDuration: "Ability Duration",
  abilityRange: "Ability Range",
  abilityEfficiency: "Ability Efficiency",
};

const NOT_SEEN: Record<ScoredVehicleKind, string> = {
  archwing:
    "augments and conditional effects (Kinetic Diversion, Superior Defenses' recharge), and your arch-gun and arch-melee",
  necramech:
    "melee, hover and slide mods, conditional effects (Necramech Augur, Rage, Repair, Rebuke), Necramech Intrinsics, and your arch-gun",
};

export interface ArchwingScorePart {
  measure: Measure;
  label: string;
  points: number;
  maxPoints: number;
  /** Times the Archwing with no mods. */
  amount: number;
  target: number;
}

export interface ArchwingGoalScore {
  goal: VehicleBuildGoal;
  score: number;
  /** Before rounding, to rank builds. */
  exact: number;
  parts: ArchwingScorePart[];
  notSeen: string;
}

export interface ArchwingGoalScores {
  valid: boolean;
  scores: ArchwingGoalScore[];
}

/**
 * Health with Armor's damage reduction, plus Shields. Armor reduces damage by
 * armor / (armor + 300) for Warframes (wiki Armor page); the Archwing pages don't say
 * otherwise, so the same is assumed.
 */
export function archwingEffectiveHealth(
  stats: Pick<ArchwingCalculationResult["stats"], "health" | "shield" | "armor">,
): number {
  return stats.health * (1 + stats.armor / 300) + stats.shield;
}

function bareStats(archwing: Archwing) {
  return {
    health: archwing.rank30Stats.health,
    shield: archwing.rank30Stats.shield,
    armor: archwing.baseStats.armor,
    energy: archwing.rank30Stats.energy,
    speed: archwing.baseStats.sprintSpeed,
  };
}

function measureAmount(
  measure: Measure,
  stats: ArchwingCalculationResult["stats"],
  archwing: Archwing,
): number {
  const bare = bareStats(archwing);
  const ratio = (value: number, base: number) => (base > 0 ? value / base : 1);
  switch (measure) {
    case "toughness":
      return ratio(archwingEffectiveHealth(stats), archwingEffectiveHealth(bare));
    case "energy":
      return ratio(stats.energy, bare.energy);
    case "speed":
      return ratio(stats.speed, bare.speed);
    default:
      return stats[measure];
  }
}

/** How well a calculated Archwing build fits a goal, out of 100. */
export function scoreArchwingResult(
  result: ArchwingCalculationResult,
  archwing: Archwing,
  goal: ArchwingBuildGoal,
): ArchwingGoalScore {
  return scoreVehicleResult("archwing", result, archwing, goal);
}

/** How well a calculated Necramech build fits a goal, out of 100. */
export function scoreNecramechResult(
  result: ArchwingCalculationResult,
  necramech: Necramech,
  goal: NecramechBuildGoal,
): ArchwingGoalScore {
  return scoreVehicleResult("necramech", result, necramech, goal);
}

export function scoreVehicleResult(
  kind: ScoredVehicleKind,
  result: ArchwingCalculationResult,
  archwing: Archwing,
  goal: VehicleBuildGoal,
): ArchwingGoalScore {
  const parts: ArchwingScorePart[] = [];
  let exact = 0;
  for (const [measure, rule] of Object.entries(GOAL_RULES[kind][goal] ?? {}) as [
    Measure,
    MeasureRule,
  ][]) {
    const amount = measureAmount(measure, result.stats, archwing);
    const points = rule.points * clamp01((amount - 1) / (rule.target - 1));
    exact += points;
    parts.push({
      measure,
      label: MEASURE_LABELS[measure],
      points: Math.round(points),
      maxPoints: rule.points,
      amount,
      target: rule.target,
    });
  }
  return { goal, score: Math.round(exact), exact, parts, notSeen: NOT_SEEN[kind] };
}

/** Every goal's score for a calculated build. */
export function scoreArchwingGoals(
  result: ArchwingCalculationResult,
  archwing: Archwing,
): ArchwingGoalScores {
  return scoreVehicleGoals("archwing", result, archwing);
}

export function scoreNecramechGoals(
  result: ArchwingCalculationResult,
  necramech: Necramech,
): ArchwingGoalScores {
  return scoreVehicleGoals("necramech", result, necramech);
}

export function scoreVehicleGoals(
  kind: ScoredVehicleKind,
  result: ArchwingCalculationResult,
  archwing: Archwing,
): ArchwingGoalScores {
  return {
    valid: result.valid,
    scores: goalsOf(kind).map((goal) => scoreVehicleResult(kind, result, archwing, goal)),
  };
}

export interface MadeArchwingBuild {
  configuration: BuildConfiguration;
  score: number;
  forma: number;
  capacityLeft: number;
  /** Mods it chose, not counting the ones the player kept. */
  added: string[];
}

export interface MakeArchwingBuildsOptions {
  maxForma: number;
  /** Keep the mods in the current build, at their ranks. */
  keepMods?: boolean;
}

interface MakerPick extends ArrangePick {
  mod: ArchwingMod;
  kept: boolean;
}

/** All goals' scores added up: fills slots the goal itself has no more use for. */
function allGoals(
  kind: ScoredVehicleKind,
  result: ArchwingCalculationResult,
  archwing: Archwing,
): number {
  return goalsOf(kind).reduce(
    (sum, g) => sum + scoreVehicleResult(kind, result, archwing, g).exact,
    0,
  );
}

/**
 * Makes up to three Archwing builds for a goal: the best within the Forma limit, then with
 * about half as much Forma, and with none.
 */
export function makeArchwingBuilds(
  input: ArchwingEngineInput,
  catalog: ArchwingCatalog,
  goal: ArchwingBuildGoal,
  options: MakeArchwingBuildsOptions,
): MadeArchwingBuild[] {
  return makeVehicleBuilds(
    "archwing",
    { ...input, itemId: input.archwingId },
    vehicleCatalog("archwing", catalog),
    goal,
    options,
  );
}

/** Makes up to three Necramech builds for a goal, as for Archwings. */
export function makeNecramechBuilds(
  input: NecramechEngineInput,
  catalog: NecramechCatalog,
  goal: NecramechBuildGoal,
  options: MakeArchwingBuildsOptions,
): MadeArchwingBuild[] {
  return makeVehicleBuilds(
    "necramech",
    { ...input, itemId: input.necramechId },
    vehicleCatalog("necramech", catalog),
    goal,
    options,
  );
}

export function makeVehicleBuilds(
  kind: ScoredVehicleKind,
  input: VehicleEngineInput,
  catalog: VehicleCatalog<Archwing>,
  goal: VehicleBuildGoal,
  options: MakeArchwingBuildsOptions,
): MadeArchwingBuild[] {
  const archwing = catalog.items.get(input.itemId);
  if (!archwing) return [];
  const maxForma = Math.max(0, Math.floor(options.maxForma));
  const layout = vehicleSlotLayout(kind, archwing).map((s) => ({
    ...s,
    kind: "normal" as const,
  }));
  const room = layout.length;

  const kept: MakerPick[] = [];
  if (options.keepMods) {
    for (const s of input.configuration.slots) {
      const mod = s.modId ? catalog.mods.get(s.modId) : undefined;
      if (mod && !vehicleSlotProblem(kind, mod, archwing)) {
        kept.push({ mod, rank: s.rank, kind: "normal", kept: true });
      }
    }
  }
  const keptFamilies = new Set(kept.map((p) => modFamily(p.mod)));
  const candidates: MakerPick[] = playerMods(catalog.mods.values())
    .filter((mod) => !vehicleSlotProblem(kind, mod, archwing) && !keptFamilies.has(modFamily(mod)))
    .map((mod) => ({ mod, rank: mod.maxRank, kind: "normal" as const, kept: false }))
    .sort((a, b) => a.mod.id.localeCompare(b.mod.id));

  const made: MadeArchwingBuild[] = [];
  const seen = new Set<string>();
  for (const budget of [...new Set([maxForma, Math.floor(maxForma / 2), 0])]) {
    const build = (picks: MakerPick[], forma = budget) => {
      const configuration: BuildConfiguration = {
        ...input.configuration,
        slots: arrangeMods(layout, picks, forma),
      };
      const result = calculateVehicleBuild(kind, { ...input, configuration }, catalog);
      const ok = result.valid && result.forma.total <= forma;
      const score = scoreVehicleResult(kind, result, archwing, goal);
      return {
        configuration,
        result,
        ok,
        value: score.exact,
        all: allGoals(kind, result, archwing),
      };
    };
    type Built = ReturnType<typeof build>;
    // The goal first, then every goal's score, then capacity left.
    const gain = (a: Built, b: Built) =>
      b.value - a.value ||
      b.all - a.all ||
      b.result.capacity.remaining - a.result.capacity.remaining;

    let picks = [...kept];
    while (picks.length && !build(picks).ok) {
      const fewer = picks
        .map((_, i) => ({ b: build(picks.filter((_, j) => j !== i)), i }))
        .sort((x, y) => Number(y.b.ok) - Number(x.b.ok) || y.b.value - x.b.value || x.i - y.i)[0]!;
      picks = picks.filter((_, j) => j !== fewer.i);
    }
    let current = build(picks);
    const families = (list: MakerPick[]) => new Set(list.map((p) => modFamily(p.mod)));

    for (let round = 0; round < 6; round++) {
      let changed = false;
      while (picks.length < room) {
        const taken = families(picks);
        let best: { picks: MakerPick[]; b: Built } | null = null;
        for (const c of candidates) {
          if (taken.has(modFamily(c.mod))) continue;
          const b = build([...picks, c]);
          if (!b.ok || gain(current, b) <= 1e-9) continue;
          if (!best || gain(best.b, b) > 0) best = { picks: [...picks, c], b };
        }
        if (!best) break;
        picks = best.picks;
        current = best.b;
        changed = true;
      }
      let best: { picks: MakerPick[]; b: Built } | null = null;
      for (const [i, old] of picks.entries()) {
        if (old.kept) continue;
        const others = picks.filter((_, j) => j !== i);
        const taken = families(others);
        for (const c of candidates) {
          if (taken.has(modFamily(c.mod)) || c.mod.id === old.mod.id) continue;
          const b = build([...others, c]);
          if (!b.ok || gain(current, b) <= 1e-9) continue;
          if (!best || gain(best.b, b) > 0) best = { picks: [...others, c], b };
        }
      }
      if (best) {
        picks = best.picks;
        current = best.b;
        changed = true;
      }
      if (!changed) break;
    }

    let result = current;
    // The same mods often fit with less Forma than the limit.
    for (let forma = 0; forma < budget; forma++) {
      const b = build(picks, forma);
      if (b.ok && b.value >= result.value - 1e-9) {
        result = b;
        break;
      }
    }
    if (!result.ok) continue;
    const key = picks
      .map((p) => `${p.mod.id}:${p.rank}`)
      .sort()
      .join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    made.push({
      configuration: result.configuration,
      score: Math.round(result.value),
      forma: result.result.forma.total,
      capacityLeft: result.result.capacity.remaining,
      added: picks.filter((p) => !p.kept).map((p) => p.mod.id),
    });
  }
  const filled = (m: MadeArchwingBuild) => m.configuration.slots.filter((s) => s.modId).length;
  const worse = (a: MadeArchwingBuild, b: MadeArchwingBuild) =>
    filled(b) >= filled(a) &&
    b.score >= a.score &&
    b.forma <= a.forma &&
    (b.score > a.score || b.forma < a.forma || b.capacityLeft > a.capacityLeft);
  return made
    .filter((a) => !made.some((b) => b !== a && worse(a, b)))
    .sort((a, b) => b.score - a.score || filled(b) - filled(a) || a.forma - b.forma);
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
