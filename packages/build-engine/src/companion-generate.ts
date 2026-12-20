import {
  COMPANION_PART_KINDS,
  MODULAR_COMPANION_PARTS,
  type BuildConfiguration,
  type Companion,
  type CompanionMod,
  type CompanionPart,
} from "@cephalon-forge/shared";
import {
  calculateCompanionBuild,
  chosenCompanionParts,
  companionRank30Stats,
  companionSlotLayout,
  companionSlotProblem,
  type CompanionCalculationResult,
  type CompanionCatalog,
  type CompanionEngineInput,
  type CompanionStatId,
  type ModularConfiguration,
} from "./companion";
import { parseEffects } from "./effects";
import { modFamily } from "./families";
import { arrangeMods, type ArrangePick } from "./generate";
import { playerMods } from "./variants";

/*
 * The companion build maker and its goal scores.
 *
 * Survival is mostly calculated: the companion's Health, Shields and Armor as effective
 * health. Support is mostly what precepts and mods do for you (Vacuum, Guardian, Medi-Ray),
 * which no number shows, so those are this site's own picks with points, one table to argue
 * with. The maker works like the weapon one: add the mod that raises the score most, swap
 * mods for better ones, spend Forma where it saves the most capacity, and check every build
 * with calculateCompanionBuild.
 */

export const COMPANION_GOALS = {
  survival: "Survival",
  support: "Support",
} as const;

export type CompanionBuildGoal = keyof typeof COMPANION_GOALS;

/** A mod the score can't calculate, with its points and why, in the player's words. */
export interface CompanionPick {
  id: string;
  points: number;
  why: string;
}

/*
 * Mods that only fit some companions are listed too: the maker skips what doesn't fit.
 * Variants of one mod (Regen and Primed Regen) can't be equipped together, so listing both
 * only lets the maker take the better one it can.
 */
export const COMPANION_PICKS: Record<CompanionBuildGoal, CompanionPick[]> = {
  survival: [
    { id: "primed-regen", points: 15, why: "gets back up 35s sooner, invulnerable for 10s" },
    { id: "regen", points: 12, why: "gets back up 20s sooner, invulnerable for 10s" },
    { id: "tek-assault", points: 15, why: "may shrug off a killing blow" },
    { id: "medi-pet-kit", points: 10, why: "heals itself and gets back up sooner" },
    { id: "repair-kit", points: 8, why: "heals itself" },
    { id: "restorative-bond", points: 6, why: "Health Orbs heal it more and speed its recovery" },
    { id: "reawaken", points: 8, why: "Energy Orbs speed its recovery" },
    { id: "iatric-mycelium", points: 8, why: "a trail of spores heals it and its allies" },
    { id: "synth-fiber", points: 4, why: "Health Orbs double its armor for 12s" },
  ],
  support: [
    { id: "vacuum", points: 25, why: "picks up loot around you" },
    { id: "fetch", points: 25, why: "picks up loot around you" },
    { id: "charm", points: 25, why: "now and then doubles resources or gives other good fortune" },
    { id: "primed-animal-instinct", points: 15, why: "shows loot and enemies on the minimap" },
    { id: "animal-instinct", points: 12, why: "shows loot and enemies on the minimap" },
    { id: "guardian", points: 15, why: "refills your shields when they run out" },
    { id: "shield-charger", points: 12, why: "raises your shields and their recharge" },
    { id: "protect", points: 15, why: "refills your shields and its own" },
    { id: "medi-ray", points: 15, why: "heals you now and then" },
    { id: "primed-pack-leader", points: 15, why: "heals you when it hits" },
    { id: "pack-leader", points: 12, why: "heals you when it hits" },
    { id: "hunter-recovery", points: 10, why: "heals you from the damage it deals" },
    { id: "iatric-mycelium", points: 12, why: "a trail of spores heals you and your allies" },
    { id: "loyal-companion", points: 10, why: "75% damage reduction when your health is low" },
    { id: "negate", points: 12, why: "blocks a status effect on you every 5s" },
    { id: "ghost", points: 12, why: "cloaks you when enemies are near" },
    { id: "energy-generator", points: 12, why: "drops Energy Orbs" },
    { id: "cats-eye", points: 12, why: "critical chance for your squad" },
    { id: "molecular-conversion", points: 10, why: "turns damage into shields for you" },
    { id: "sacrifice", points: 10, why: "revives you when you go down" },
    { id: "transfusion", points: 8, why: "helps revive you when you go down" },
    { id: "sanctuary", points: 6, why: "shields you while you revive an ally" },
    { id: "shelter", points: 6, why: "shields you while you revive an ally" },
    { id: "stasis-field", points: 8, why: "slows enemy shots around you" },
    { id: "loyal-retriever", points: 8, why: "a chance to double credits and resources" },
    { id: "prosperous-retriever", points: 6, why: "a chance to double credits" },
    { id: "resourceful-retriever", points: 6, why: "a chance to double resources" },
  ],
};

/** How each goal's 100 points split between calculated toughness and the picks above. */
const GOAL_POINTS: Record<CompanionBuildGoal, { toughness: number; picks: number }> = {
  survival: { toughness: 80, picks: 20 },
  support: { toughness: 30, picks: 70 },
};

/**
 * Effective health (times the companion with no mods or parts) that earns every toughness
 * point. Enhanced Vitality, Calculated Redirection and Metal Fiber at max rank together reach
 * 6.5× to 8.4×, so survival needs all three; support is happy with less.
 */
const TOUGHNESS_TARGET: Record<CompanionBuildGoal, number> = { survival: 7, support: 3 };

/** What each goal's score can't see. */
const NOT_SEEN: Record<CompanionBuildGoal, string> = {
  survival: "what its precepts do in a fight, and Link mods, which depend on your Warframe",
  support: "how often precepts trigger, and Link mods, which depend on your Warframe",
};

export interface CompanionScorePart {
  measure: "toughness" | "picks";
  label: string;
  points: number;
  maxPoints: number;
  /** Toughness: effective health as a multiple of the bare companion. Picks: points earned before the cap. */
  amount: number;
  target: number;
}

export interface CompanionGoalScore {
  goal: CompanionBuildGoal;
  score: number;
  /** Before rounding, to rank builds. */
  exact: number;
  parts: CompanionScorePart[];
  /** The picks this build has, with their points. */
  picks: CompanionPick[];
  notSeen: string;
}

/**
 * Health with armour's damage reduction, plus shields. Armour reduces damage by
 * armour / (armour + 300): the wiki's Armor page gives that for Warframes and doesn't say
 * what companions use, so it's an assumption for them.
 */
export function companionEffectiveHealth(stats: Record<CompanionStatId, number>): number {
  return stats.health * (1 + stats.armor / 300) + stats.shield;
}

/** The companion with no mods and no parts' bonuses: what toughness is measured against. */
function bareEffectiveHealth(companion: Companion): number {
  return companionEffectiveHealth(companionRank30Stats(companion));
}

/** How well a calculated companion build fits a goal, out of 100. */
export function scoreCompanionResult(
  result: CompanionCalculationResult,
  companion: Companion,
  goal: CompanionBuildGoal,
): CompanionGoalScore {
  const split = GOAL_POINTS[goal];
  const bare = bareEffectiveHealth(companion);
  const times = bare > 0 ? companionEffectiveHealth(result.stats) / bare : 1;
  const target = TOUGHNESS_TARGET[goal];
  // Points from 1× (no gain) to the target.
  const toughness = split.toughness * clamp01((times - 1) / (target - 1));
  const equipped = new Set(result.slots.map((s) => s.modId).filter((id) => id !== null));
  const picks = COMPANION_PICKS[goal].filter((p) => equipped.has(p.id));
  const pickPoints = picks.reduce((sum, p) => sum + p.points, 0);
  const fromPicks = Math.min(split.picks, pickPoints);
  const exact = toughness + fromPicks;
  return {
    goal,
    score: Math.round(exact),
    exact,
    parts: [
      {
        measure: "toughness",
        label: "Health, Shields and Armor",
        points: Math.round(toughness),
        maxPoints: split.toughness,
        amount: times,
        target,
      },
      {
        measure: "picks",
        label: goal === "survival" ? "Keeps itself going" : "Helps you",
        points: Math.round(fromPicks),
        maxPoints: split.picks,
        amount: pickPoints,
        target: split.picks,
      },
    ],
    picks,
    notSeen: NOT_SEEN[goal],
  };
}

export interface CompanionGoalScores {
  valid: boolean;
  scores: CompanionGoalScore[];
}

/** Every goal's score for a calculated build. */
export function scoreCompanionGoals(
  result: CompanionCalculationResult,
  companion: Companion,
): CompanionGoalScores {
  return {
    valid: result.valid,
    scores: (Object.keys(COMPANION_GOALS) as CompanionBuildGoal[]).map((goal) =>
      scoreCompanionResult(result, companion, goal),
    ),
  };
}

export interface MadeCompanionBuild {
  configuration: BuildConfiguration;
  score: number;
  forma: number;
  capacityLeft: number;
  /** Mods it chose, not counting the ones the player kept. */
  added: string[];
  /** MOAs and Hounds: the parts it changed (Core, Gyro…), if any. */
  changedParts: string[];
}

export interface MakeCompanionBuildsOptions {
  maxForma: number;
  /** Keep the mods in the current build, at their ranks. */
  keepMods?: boolean;
  /** MOAs and Hounds: also choose the parts that suit the goal best. */
  chooseParts?: boolean;
}

interface MakerPick extends ArrangePick {
  mod: CompanionMod;
  kept: boolean;
}

/** Whether a mod adds Health, Shields or Armor that the engine counts. */
function addsToughness(mod: CompanionMod): boolean {
  const { effects } = parseEffects(mod.rankDescriptions?.[mod.maxRank]);
  return effects.some(
    (e) => e.kind === "percent" && ["health", "shield", "shields", "armor"].includes(e.stat),
  );
}

interface Context {
  input: CompanionEngineInput;
  catalog: CompanionCatalog;
  companion: Companion;
  goal: CompanionBuildGoal;
  pickPoints: Map<string, number>;
  /** The other goal's picks, best first: they fill slots this goal has no use for. */
  spare: string[];
}

function layoutFor(ctx: Context, modular: ModularConfiguration | undefined) {
  const parts = chosenCompanionParts(modular, ctx.catalog.companionParts);
  return companionSlotLayout(ctx.companion, parts).map((s) => ({
    slotId: s.slotId,
    kind: "normal" as const,
    defaultPolarity: s.defaultPolarity,
  }));
}

/**
 * Puts precepts in the order the goal wants them: precepts are used top-left first, so the
 * ones that score go first. Mods only trade places with other precepts.
 */
function orderPrecepts(slots: BuildConfiguration["slots"], ctx: Context) {
  const preceptAt = slots
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.modId && ctx.catalog.companionMods.get(s.modId)?.isPrecept);
  const sorted = [...preceptAt].sort(
    (a, b) =>
      (ctx.pickPoints.get(b.s.modId!) ?? 0) - (ctx.pickPoints.get(a.s.modId!) ?? 0) || a.i - b.i,
  );
  const next = slots.map((s) => ({ ...s }));
  preceptAt.forEach(({ i }, n) => {
    const from = sorted[n]!.s;
    next[i] = { ...next[i]!, modId: from.modId, rank: from.rank };
  });
  return next;
}

function makeOne(ctx: Context, candidates: MakerPick[], kept: MakerPick[], budget: number) {
  const modular = ctx.input.configuration.modular;
  const layout = layoutFor(ctx, modular);
  const room = layout.length;
  const build = (picks: MakerPick[], forma = budget, parts = modular, slotsFor = layout) => {
    const configuration: BuildConfiguration = {
      ...ctx.input.configuration,
      ...(parts ? { modular: parts } : {}),
      slots: arrangeMods(slotsFor, picks, forma),
    };
    const result = calculateCompanionBuild({ ...ctx.input, configuration }, ctx.catalog);
    const ok = result.valid && result.forma.total <= forma;
    const score = scoreCompanionResult(result, ctx.companion, ctx.goal);
    return { configuration, result, ok, value: score.exact, score: score.score };
  };
  type Built = ReturnType<typeof build>;
  const better = (a: Built, b: Built) =>
    b.value - a.value || b.result.capacity.remaining - a.result.capacity.remaining;

  let picks = [...kept];
  // Kept mods can start over capacity: drop the one whose loss costs least until it fits.
  while (picks.length && !build(picks).ok) {
    const fewer = picks
      .map((_, i) => ({ b: build(picks.filter((_, j) => j !== i)), i }))
      .sort((x, y) => Number(y.b.ok) - Number(x.b.ok) || y.b.value - x.b.value || x.i - y.i)[0]!;
    picks = picks.filter((_, j) => j !== fewer.i);
  }
  let current = build(picks);
  const families = () => new Set(picks.map((p) => modFamily(p.mod)));

  for (let round = 0; round < 6; round++) {
    let changed = false;
    for (let step = 0; step < room; step++) {
      if (picks.length >= room) break;
      const taken = families();
      let best: { picks: MakerPick[]; b: Built } | null = null;
      for (const c of candidates) {
        if (taken.has(modFamily(c.mod))) continue;
        const b = build([...picks, c]);
        if (!b.ok || b.value <= current.value + 1e-9) continue;
        if (!best || better(best.b, b) > 0) best = { picks: [...picks, c], b };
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
      const taken = new Set(others.map((p) => modFamily(p.mod)));
      for (const c of candidates) {
        if (taken.has(modFamily(c.mod)) || c.mod.id === old.mod.id) continue;
        const b = build([...others, c]);
        if (!b.ok || b.value <= current.value + 1e-9) continue;
        if (!best || better(best.b, b) > 0) best = { picks: [...others, c], b };
      }
    }
    if (best) {
      picks = best.picks;
      current = best.b;
      changed = true;
    }
    if (!changed) break;
  }

  // Slots the score has no more use for still get a mod that adds effective health.
  for (let step = 0; step < room && picks.length < room; step++) {
    const taken = families();
    let best: { picks: MakerPick[]; b: Built; ehp: number } | null = null;
    for (const c of candidates) {
      if (taken.has(modFamily(c.mod))) continue;
      const b = build([...picks, c]);
      if (!b.ok || b.value < current.value - 1e-9) continue;
      const ehp = companionEffectiveHealth(b.result.stats);
      if (ehp <= companionEffectiveHealth(current.result.stats) + 1e-9) continue;
      if (!best || ehp > best.ehp) best = { picks: [...picks, c], b, ehp };
    }
    if (!best) break;
    picks = best.picks;
    current = best.b;
  }

  // Then the other goal's picks, so a build doesn't come back with slots it could fill.
  for (const id of ctx.spare) {
    if (picks.length >= room) break;
    const c = candidates.find((m) => m.mod.id === id);
    if (!c || families().has(modFamily(c.mod))) continue;
    const b = build([...picks, c]);
    if (!b.ok || b.value < current.value - 1e-9) continue;
    picks = [...picks, c];
    current = b;
  }

  return { picks, current, build };
}

/** Every combination of a MOA's or Hound's parts, keeping its gilding. */
function partCombinations(
  companion: Companion,
  modular: ModularConfiguration,
  parts: ReadonlyMap<string, CompanionPart>,
): ModularConfiguration[] {
  if (!companion.modular) return [];
  let combos: ModularConfiguration[] = [{ gilded: modular.gilded }];
  for (const kind of MODULAR_COMPANION_PARTS[companion.modular]) {
    const options = [...parts.values()].filter(
      (p) => p.modular === companion.modular && p.part === kind,
    );
    combos = combos.flatMap((c) => options.map((p) => ({ ...c, [kind]: p.id })));
  }
  return combos;
}

/**
 * Makes up to three companion builds for a goal: the best within the Forma limit, then with
 * about half as much Forma, and with none. MOAs and Hounds take Forma only when gilded.
 */
export function makeCompanionBuilds(
  input: CompanionEngineInput,
  catalog: CompanionCatalog,
  goal: CompanionBuildGoal,
  options: MakeCompanionBuildsOptions,
): MadeCompanionBuild[] {
  const companion = catalog.companions.get(input.companionId);
  if (!companion) return [];
  const modular = input.configuration.modular;
  const gilded = !companion.modular || modular?.gilded !== false;
  const maxForma = gilded ? Math.max(0, Math.floor(options.maxForma)) : 0;
  const pickPoints = new Map(COMPANION_PICKS[goal].map((p) => [p.id, p.points]));
  const other: CompanionBuildGoal = goal === "survival" ? "support" : "survival";
  const spare = [...COMPANION_PICKS[other]]
    .sort((a, b) => b.points - a.points)
    .map((p) => p.id)
    .filter((id) => !pickPoints.has(id));
  const ctx: Context = { input, catalog, companion, goal, pickPoints, spare };

  const kept: MakerPick[] = [];
  if (options.keepMods) {
    for (const s of input.configuration.slots) {
      const mod = s.modId ? catalog.companionMods.get(s.modId) : undefined;
      if (mod && !companionSlotProblem(mod, companion)) {
        kept.push({ mod, rank: s.rank, kind: "normal", kept: true });
      }
    }
  }
  const keptFamilies = new Set(kept.map((p) => modFamily(p.mod)));
  const candidates: MakerPick[] = playerMods(catalog.companionMods.values())
    .filter(
      (mod) =>
        !companionSlotProblem(mod, companion) &&
        !keptFamilies.has(modFamily(mod)) &&
        (pickPoints.has(mod.id) || spare.includes(mod.id) || addsToughness(mod)),
    )
    .map((mod) => ({ mod, rank: mod.maxRank, kind: "normal" as const, kept: false }))
    // Same order every time, so the same request makes the same builds.
    .sort((a, b) => a.mod.id.localeCompare(b.mod.id));

  const made: MadeCompanionBuild[] = [];
  const seen = new Set<string>();
  for (const budget of [...new Set([maxForma, Math.floor(maxForma / 2), 0])]) {
    const { picks, build } = makeOne(ctx, candidates, kept, budget);
    let best = build(picks);
    // MOAs and Hounds: the same mods may do better with other parts.
    if (options.chooseParts && modular && companion.modular) {
      for (const parts of partCombinations(companion, modular, catalog.companionParts)) {
        const b = build(picks, budget, parts, layoutFor(ctx, parts));
        if (!b.ok) continue;
        // Past the score's target, more effective health still decides.
        const gain =
          b.value - best.value ||
          companionEffectiveHealth(b.result.stats) - companionEffectiveHealth(best.result.stats);
        if (gain > 1e-9) best = b;
      }
    }
    // The same mods often fit with less Forma than the limit.
    const parts = best.configuration.modular;
    for (let forma = 0; forma < budget; forma++) {
      const b = build(picks, forma, parts, layoutFor(ctx, parts));
      if (b.ok && b.value >= best.value - 1e-9) {
        best = b;
        break;
      }
    }
    if (!best.ok) continue;
    const key = [
      ...picks.map((p) => `${p.mod.id}:${p.rank}`).sort(),
      ...COMPANION_PART_KINDS.map((k) => parts?.[k] ?? ""),
    ].join(",");
    if (seen.has(key)) continue;
    seen.add(key);

    // Precepts in the goal's order, if the build still fits that way.
    let configuration = best.configuration;
    let result = best.result;
    const ordered = { ...configuration, slots: orderPrecepts(configuration.slots, ctx) };
    const check = calculateCompanionBuild({ ...input, configuration: ordered }, catalog);
    if (check.valid && check.forma.total <= budget) {
      configuration = ordered;
      result = check;
    }
    made.push({
      configuration,
      score: scoreCompanionResult(result, companion, goal).score,
      forma: result.forma.total,
      capacityLeft: result.capacity.remaining,
      added: picks.filter((p) => !p.kept).map((p) => p.mod.id),
      changedParts: COMPANION_PART_KINDS.filter((k) => modular?.[k] !== configuration.modular?.[k]),
    });
  }
  const filled = (m: MadeCompanionBuild) => m.configuration.slots.filter((s) => s.modId).length;
  const worse = (a: MadeCompanionBuild, b: MadeCompanionBuild) =>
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
