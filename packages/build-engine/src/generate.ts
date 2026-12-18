import type { BuildConfiguration, BuildGoal, Mod, ModSlot, Warframe } from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import { slotCompatibility } from "./compatibility";
import { rankEffects } from "./effects";
import { modFamily } from "./families";
import { playerMods } from "./variants";
import { auraBonus, modDrain, STANDARD_POLARITIES, UMBRA, UNIVERSAL } from "./polarity";
import { setArcane, setShard } from "./configuration";
import { ARCANE_SLOTS, SHARD_SLOTS } from "./extras";
import { EXILUS_UNCONFIRMED } from "./rules/registry";
import { survivableLevel } from "./level";
import { PLAYER_BONUS, playerRule, type GoalStats } from "./community";
import { scoreBuild } from "./score";
import { slotLayout, type SlotKind } from "./slots";
import type { BuildCalculationResult, BuildEngineInput, EngineCatalog } from "./types";

/*
 * The build maker: whole builds for a goal, within a Forma limit.
 *
 * It adds the mod that raises the goal score most, one at a time, then tries swapping
 * each one for something better, until nothing helps. Mods go where their polarity costs
 * least, and Forma goes where it saves the most capacity. Every build is checked by
 * calculateBuild, so nothing it returns breaks a rule the editor knows.
 */

export interface MadeBuild {
  configuration: BuildConfiguration;
  score: number;
  /** Forma the build needs, as the editor counts it. */
  forma: number;
  capacityLeft: number;
  /** Mods it chose, not counting the ones the player kept. */
  added: string[];
  /** Archon Shards it put in empty shard slots. */
  addedShards: { shardId: string; effectId: string }[];
  /** Arcanes it put in empty arcane slots. These don't count in the score. */
  addedArcanes: string[];
  /** True when what players use steered the choices. The score is still this site's. */
  learned: boolean;
  /**
   * Chosen items that liked player builds use: mod and arcane ids, and "shardId|effectId",
   * with the share of counted builds using them (shards: how many per build, on average).
   */
  popular: Record<string, number>;
}

/** Which Archon Shards a build may use: none, the usual ones, or Tauforged ones too. */
export type ShardChoice = "none" | "standard" | "tauforged";

/*
 * Arcanes for each goal, two each. Every arcane works only when something happens in a
 * mission (a kill, an energy pickup, being hit), which isn't calculated, so these are this
 * site's own picks, not results. Each says why, in the player's words.
 */
export const ARCANE_PICKS: Record<BuildGoal, { id: string; why: string }[]> = {
  general: [
    { id: "arcane-energize", why: "refills Energy for you and allies" },
    { id: "molt-augmented", why: "up to +60% Ability Strength from kills" },
  ],
  nuke: [
    { id: "molt-augmented", why: "up to +60% Ability Strength from kills" },
    { id: "arcane-energize", why: "refills Energy for you and allies" },
  ],
  tank: [
    { id: "arcane-guardian", why: "+900 Armor when you're hit" },
    { id: "arcane-grace", why: "Health regeneration when you're hit" },
  ],
  "ability-spam": [
    { id: "arcane-energize", why: "refills Energy for you and allies" },
    { id: "molt-efficiency", why: "up to +36% Ability Duration while your shields are up" },
  ],
  "weapon-platform": [
    { id: "arcane-avenger", why: "+45% Critical Chance when you're hit" },
    { id: "molt-augmented", why: "up to +60% Ability Strength from kills" },
  ],
  support: [
    { id: "arcane-energize", why: "refills Energy for you and allies" },
    { id: "arcane-pulse", why: "heals allies when you pick up Health" },
  ],
  farming: [
    { id: "arcane-energize", why: "refills Energy for you and allies" },
    { id: "molt-efficiency", why: "up to +36% Ability Duration while your shields are up" },
  ],
  speed: [
    { id: "arcane-agility", why: "+60% Parkour Velocity when you're hit" },
    { id: "arcane-energize", why: "refills Energy for you and allies" },
  ],
  endurance: [
    { id: "arcane-energize", why: "refills Energy for you and allies" },
    { id: "arcane-guardian", why: "+900 Armor when you're hit" },
  ],
};

export interface MakeBuildsOptions {
  /** Most Forma a build may use. */
  maxForma: number;
  /** Keep the mods in the current build, at their ranks. */
  keepMods?: boolean;
  /** Mods the player doesn't have. */
  exclude?: ReadonlySet<string>;
  /** Mods every build must have, at max rank. Ones that can't go on this Warframe are skipped. */
  include?: readonly string[];
  /** Fill empty Archon Shard slots with the effects that help the goal most. */
  shards?: ShardChoice;
  /** Fill empty arcane slots with this site's picks for the goal. */
  arcanes?: boolean;
  /**
   * What liked player builds for this Warframe and goal use. Only used when it's ready:
   * targets follow what players reach, popular mods (augments too) get bonus points, and
   * arcanes and shards come from players first. Missing lists count as empty, since this
   * comes from the server.
   */
  players?: GoalStats;
}

/** Ranks a build while choosing. Without player counts it's just the goal score. */
export type Judge = (result: BuildCalculationResult, configuration: BuildConfiguration) => number;

/** Arcanes players use this often take the place of this site's picks. */
const PLAYER_ARCANE_SHARE = 0.25;

export interface Pick {
  mod: Mod;
  rank: number;
  kind: SlotKind;
  /** From the player's build. */
  kept: boolean;
  /** Never swapped out: kept, or asked for. */
  locked: boolean;
}

/** What arrangeMods needs to know about a pick. Weapons use it too, with stances as auras. */
export interface ArrangePick {
  mod: { id: string; polarity: Mod["polarity"]; baseDrain: number };
  rank: number;
  kind: SlotKind;
}

/** What a mod costs in a slot: aura bonuses are negative, so lower is always better. */
export function drainIn(pick: ArrangePick, polarity: string | null): number {
  return pick.kind === "aura"
    ? auraBonus(pick.mod, pick.rank, polarity).drain
    : modDrain(pick.mod, pick.rank, polarity).drain;
}

/** The polarity Forma could give a slot to suit this mod, if any. */
function formaTarget(pick: ArrangePick): string | null {
  const p = pick.mod.polarity;
  if (p === UMBRA) return pick.kind === "normal" ? UMBRA : null;
  return (STANDARD_POLARITIES as readonly string[]).includes(p) ? p : null;
}

/**
 * Puts mods in slots and spends up to `budget` Forma where it saves the most capacity.
 * Mods can go in any slot of their kind, so only the polarities matter.
 */
export function arrangeMods(
  layout: { slotId: string; kind: SlotKind; defaultPolarity: string | null }[],
  picks: ArrangePick[],
  budget: number,
): ModSlot[] {
  const placed = new Map<string, ArrangePick>();
  const polarity = new Map(layout.map((s) => [s.slotId, s.defaultPolarity]));

  for (const kind of ["aura", "exilus", "normal"] as const) {
    const free = layout.filter((s) => s.kind === kind);
    const group = picks
      .filter((p) => p.kind === kind)
      .sort((a, b) => Math.abs(b.mod.baseDrain) + b.rank - (Math.abs(a.mod.baseDrain) + a.rank));
    for (const [i, pick] of group.entries()) {
      // A slot whose polarity suits a mod still to come is worth keeping for it.
      const wanted = (slot: (typeof layout)[number]) =>
        group.slice(i + 1).filter((p) => p.mod.polarity === slot.defaultPolarity).length +
        (slot.defaultPolarity === null || slot.defaultPolarity === UNIVERSAL ? 0.5 : 0);
      const slot = free
        .map((s) => ({ s, drain: drainIn(pick, s.defaultPolarity), wanted: wanted(s) }))
        .sort((a, b) => a.drain - b.drain || a.wanted - b.wanted)[0];
      if (!slot) break;
      placed.set(slot.s.slotId, pick);
      free.splice(free.indexOf(slot.s), 1);
    }
  }

  for (let used = 0; used < budget; used++) {
    let best: { slotId: string; target: string; saving: number } | null = null;
    for (const [slotId, pick] of placed) {
      const target = formaTarget(pick);
      const now = polarity.get(slotId) ?? null;
      if (!target || target === now) continue;
      const saving = drainIn(pick, now) - drainIn(pick, target);
      if (saving > (best?.saving ?? 0)) best = { slotId, target, saving };
    }
    if (!best) break;
    polarity.set(best.slotId, best.target);
  }

  return layout.map((s) => {
    const pick = placed.get(s.slotId);
    const slot: ModSlot = { slotId: s.slotId, modId: pick?.mod.id ?? null, rank: pick?.rank ?? 0 };
    const p = polarity.get(s.slotId) ?? null;
    return p !== s.defaultPolarity && p ? { ...slot, polarityOverride: p } : slot;
  });
}

const ROOM: Record<SlotKind, (w: Warframe) => number> = {
  aura: (w) => slotLayout(w).filter((s) => s.kind === "aura").length,
  exilus: () => 1,
  normal: () => 8,
};

function fitsKind(mod: Mod, kind: SlotKind, warframe: Warframe): boolean {
  if (slotCompatibility(mod, kind, warframe)) return false;
  return !(kind === "exilus" && EXILUS_UNCONFIRMED.has(mod.name));
}

/** "You lose 30% Ability Strength": a cost the stat parser doesn't read. */
const hurtsYou = (mod: Mod) =>
  (mod.rankDescriptions?.at(-1) ?? []).some((line) => /\byou lose\b/i.test(line));

/** Makes one build for a goal with at most `budget` Forma. */
function makeOne(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  warframe: Warframe,
  goal: BuildGoal,
  kept: Pick[],
  candidates: Pick[],
  budget: number,
  judge: Judge,
) {
  const layout = slotLayout(warframe);
  const room = (kind: SlotKind) => ROOM[kind](warframe);
  const build = (picks: Pick[], forma = budget) => {
    const configuration = { ...input.configuration, slots: arrangeMods(layout, picks, forma) };
    const result = calculateBuild({ ...input, configuration }, catalog);
    const ok = result.valid && result.forma.total <= forma;
    // `value` chooses, `score` is shown. They're the same without player counts.
    const value = judge(result, configuration);
    return { configuration, result, ok, value, score: scoreBuild(result, goal).score };
  };
  const better = (a: ReturnType<typeof build>, b: ReturnType<typeof build>) =>
    b.value - a.value || b.result.capacity.remaining - a.result.capacity.remaining;

  let picks = [...kept];
  // A remix can start over capacity or over the Forma limit: take out the mod whose loss
  // costs least, until it fits. Locked mods stay; the build maker's are all locked.
  while (!build(picks).ok) {
    const fewer = picks
      .map((p, i) => (p.locked ? null : build(picks.filter((_, j) => j !== i))))
      .map((b, i) => (b ? { b, i } : null))
      .filter((x) => x !== null)
      .sort((x, y) => Number(y.b.ok) - Number(x.b.ok) || y.b.value - x.b.value || x.i - y.i)[0];
    if (!fewer) break;
    picks = picks.filter((_, j) => j !== fewer.i);
  }
  // Auras rarely add to a score, but their capacity pays for everything else.
  if (!picks.some((p) => p.kind === "aura")) {
    const base = build(picks).value;
    const slot = layout.find((s) => s.kind === "aura")?.defaultPolarity ?? null;
    // Most points, then most capacity without Forma, then with it.
    const aura = candidates
      .filter((c) => c.kind === "aura")
      .map((c) => ({ c, b: build([...picks, c]) }))
      .filter((x) => x.b.ok && x.b.value >= base)
      .sort(
        (x, y) =>
          y.b.value - x.b.value ||
          drainIn(x.c, slot) - drainIn(y.c, slot) ||
          better(x.b, y.b) ||
          x.c.mod.id.localeCompare(y.c.mod.id),
      )[0];
    if (aura) picks.push(aura.c);
  }

  let current = build(picks);
  const families = () => new Set(picks.map((p) => modFamily(p.mod)));
  const open = (kind: SlotKind) => picks.filter((p) => p.kind === kind).length < room(kind);

  for (let round = 0; round < 6; round++) {
    let changed = false;
    // Add the mod that adds the most points, until none does.
    for (let step = 0; step < 12; step++) {
      const taken = families();
      let best: { picks: Pick[]; b: ReturnType<typeof build> } | null = null;
      for (const c of candidates) {
        if (c.kind === "aura" || taken.has(modFamily(c.mod)) || !open(c.kind)) continue;
        const next = [...picks, c];
        const b = build(next);
        if (!b.ok || b.value <= current.value) continue;
        if (!best || better(best.b, b) > 0) best = { picks: next, b };
      }
      if (!best) break;
      picks = best.picks;
      current = best.b;
      changed = true;
    }
    // Then swap any chosen mod for one that adds more.
    let best: { picks: Pick[]; b: ReturnType<typeof build> } | null = null;
    for (const [i, old] of picks.entries()) {
      if (old.locked || old.kind === "aura") continue;
      const others = picks.filter((_, j) => j !== i);
      const taken = new Set(others.map((p) => modFamily(p.mod)));
      for (const c of candidates) {
        if (c.kind !== old.kind || taken.has(modFamily(c.mod)) || c.mod.id === old.mod.id) continue;
        const next = [...others, c];
        const b = build(next);
        if (!b.ok || b.value <= current.value) continue;
        if (!best || better(best.b, b) > 0) best = { picks: next, b };
      }
    }
    if (best) {
      picks = best.picks;
      current = best.b;
      changed = true;
    }
    if (!changed) break;
  }

  // Slots the score has no use for still get a mod: the one that raises Max level most
  // without lowering the score, so a build never comes back with empty slots it could fill.
  for (let step = 0; step < 12; step++) {
    const taken = families();
    let best: { picks: Pick[]; b: ReturnType<typeof build>; level: number } | null = null;
    for (const c of candidates) {
      if (c.kind === "aura" || taken.has(modFamily(c.mod)) || !open(c.kind)) continue;
      const next = [...picks, c];
      const b = build(next);
      if (!b.ok || b.value < current.value) continue;
      const level = survivableLevel(warframe, b.result).level;
      if (!best || level > best.level || (level === best.level && better(best.b, b) > 0))
        best = { picks: next, b, level };
    }
    if (!best) break;
    picks = best.picks;
    current = best.b;
  }

  // The same mods often fit with less Forma than the limit.
  for (let forma = 0; forma < budget; forma++) {
    const b = build(picks, forma);
    if (b.ok) return { picks, ...b };
  }
  return { picks, ...current };
}

/**
 * Makes up to three builds for a goal: the best within the Forma limit, then the best
 * with about half as much Forma, and with none. Builds with the same mods are shown once.
 * The arcanes, shards and Reactor setting of the input stay as they are.
 */
export function makeBuilds(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  goal: BuildGoal,
  options: MakeBuildsOptions,
): MadeBuild[] {
  const warframe = catalog.warframes.get(input.warframeId);
  if (!warframe) return [];
  const maxForma = Math.max(0, Math.floor(options.maxForma));
  const start = options.keepMods ? buildPicks(input.configuration, catalog, warframe, true) : [];
  const search = searchFor(warframe, catalog, goal, options, start);

  const budgets = [...new Set([maxForma, Math.floor(maxForma / 2), 0])];
  const made: MadeBuild[] = [];
  const seen = new Set<string>();
  for (const budget of budgets) {
    const one = makeAt(input, catalog, warframe, goal, options, search, budget, search.judge);
    if (!one || seen.has(one.key)) continue;
    seen.add(one.key);
    made.push(one.made);
  }
  // A build with less Forma is only worth showing if it gives something up for it.
  // A build with empty mod slots never beats a fuller one.
  const filled = (m: MadeBuild) => m.configuration.slots.filter((s) => s.modId).length;
  const worse = (a: MadeBuild, b: MadeBuild) =>
    filled(b) >= filled(a) &&
    b.score >= a.score &&
    b.forma <= a.forma &&
    (b.score > a.score || b.forma < a.forma || b.capacityLeft > a.capacityLeft);
  return made
    .filter((a) => !made.some((b) => b !== a && worse(a, b)))
    .sort((a, b) => b.score - a.score || filled(b) - filled(a) || a.forma - b.forma);
}

/** A build's mods as picks. Locked ones are never swapped out. */
export function buildPicks(
  configuration: BuildConfiguration,
  catalog: EngineCatalog,
  warframe: Warframe,
  locked: boolean,
): Pick[] {
  const kinds = new Map(slotLayout(warframe).map((s) => [s.slotId, s.kind]));
  const picks: Pick[] = [];
  for (const s of configuration.slots) {
    const mod = s.modId ? catalog.mods.get(s.modId) : undefined;
    const kind = kinds.get(s.slotId);
    if (mod && kind) picks.push({ mod, rank: s.rank, kind, kept: true, locked });
  }
  return picks;
}

export type Search = ReturnType<typeof searchFor>;

/**
 * What a search starts from: the given picks plus the mods asked for, the mods it may add,
 * and how it judges builds (the goal score, and player counts when they're ready).
 */
export function searchFor(
  warframe: Warframe,
  catalog: EngineCatalog,
  goal: BuildGoal,
  options: MakeBuildsOptions,
  start: Pick[],
) {
  const kept: Pick[] = [...start];
  for (const id of options.include ?? []) {
    const mod = catalog.mods.get(id);
    if (!mod || kept.some((p) => modFamily(p.mod) === modFamily(mod))) continue;
    const used = (kind: SlotKind) => kept.filter((p) => p.kind === kind).length;
    const kind = (["aura", "exilus", "normal"] as const).find(
      (k) => fitsKind(mod, k, warframe) && used(k) < ROOM[k](warframe),
    );
    if (kind) kept.push({ mod, rank: mod.maxRank, kind, kept: false, locked: true });
  }
  const keptFamilies = new Set(kept.map((p) => modFamily(p.mod)));

  const players = options.players?.ready ? options.players : undefined;
  const popularMods = new Map((players?.mods ?? []).map((m) => [m.id, m.share]));
  const rule = players ? playerRule(goal, players) : undefined;
  const judge: Judge = (result, configuration) =>
    scoreBuild(result, goal, rule).score +
    configuration.slots.reduce(
      (sum, s) => sum + (s.modId ? (popularMods.get(s.modId) ?? 0) * PLAYER_BONUS : 0),
      0,
    );

  const candidates: Pick[] = [];
  for (const mod of playerMods(catalog.mods.values())) {
    if (options.exclude?.has(mod.id)) continue;
    if (keptFamilies.has(modFamily(mod))) continue;
    for (const kind of ["aura", "exilus", "normal"] as const) {
      if (!fitsKind(mod, kind, warframe)) continue;
      // Auras are chosen for capacity too, unless they cost you something the score can't
      // see, like Power Donation. Other mods only help if the score can see them.
      if (kind === "aura" && hurtsYou(mod)) continue;
      // Popular ones are the exception: that's how augments get chosen.
      if (
        kind !== "aura" &&
        rankEffects(mod, mod.maxRank).effects.length === 0 &&
        !popularMods.has(mod.id)
      )
        continue;
      candidates.push({ mod, rank: mod.maxRank, kind, kept: false, locked: false });
    }
  }
  // Same order every time, so the same request makes the same builds.
  candidates.sort((a, b) => a.mod.id.localeCompare(b.mod.id) || a.kind.localeCompare(b.kind));
  return { kept, candidates, judge, players, popularMods };
}

/**
 * One build within `budget` Forma, with shards and arcanes if asked, or null if none fits.
 * `key` is its mods, to spot the same build made twice.
 */
export function makeAt(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  warframe: Warframe,
  goal: BuildGoal,
  options: MakeBuildsOptions,
  search: Search,
  budget: number,
  judge: Judge,
): { made: MadeBuild; key: string } | null {
  const { kept, candidates, players, popularMods } = search;
  const own = input.configuration.shards;
  const withShards = (c: BuildConfiguration, shards: BuildConfiguration["shards"]) => ({
    ...c,
    shards,
  });
  let b = makeOne(input, catalog, warframe, goal, kept, candidates, budget, judge);
  if (!b.ok) return null;
  const extrasFor = (start: BuildConfiguration, arcanes = options.arcanes) =>
    addExtras(input, catalog, warframe, goal, start, { ...options, arcanes }, judge, players);
  let extras = extrasFor(b.configuration);
  // Shards can do what mods do, which frees mod slots for something else: choose shards
  // for the build before its mods, make the mods around them, then choose the shards
  // again for those mods. Keep whichever scores more.
  if (extras?.added.addedShards.length) {
    const first = extrasFor(input.configuration, false);
    const around = {
      ...input,
      configuration: withShards(input.configuration, first?.configuration.shards ?? own),
    };
    const again = makeOne(around, catalog, warframe, goal, kept, candidates, budget, judge);
    const redo = again.ok && extrasFor(withShards(again.configuration, own));
    if (redo && redo.value > extras.value) {
      b = again;
      extras = redo;
    }
  }
  const key = b.picks
    .map((p) => `${p.mod.id}:${p.rank}`)
    .sort()
    .join(",");
  const made = extras
    ? { ...toMade(extras.configuration, extras.result, extras.score, b.picks), ...extras.added }
    : toMade(b.configuration, b.result, b.score, b.picks);
  if (players) {
    made.learned = true;
    for (const id of made.added) {
      const share = popularMods.get(id);
      if (share) made.popular[id] = share;
    }
  }
  return { made, key };
}

/**
 * Puts Archon Shards and arcanes in a made build's empty slots, if asked. Shards go one
 * slot at a time to the effect that raises the score most (then Max level); arcanes are
 * the goal's picks. Slots the player filled are left alone.
 */
function addExtras(
  input: BuildEngineInput,
  catalog: EngineCatalog,
  warframe: Warframe,
  goal: BuildGoal,
  start: BuildConfiguration,
  options: MakeBuildsOptions,
  judge: Judge,
  players: GoalStats | undefined,
) {
  const shardChoice = options.shards ?? "none";
  if (shardChoice === "none" && !options.arcanes) return null;
  let configuration = start;
  const added: Extras = { addedShards: [], addedArcanes: [], popular: {} };
  const emptyShardSlot = () =>
    SHARD_SLOTS.find(
      (slotId) => !configuration.shards.some((x) => x.slotId === slotId && x.shardId),
    );

  // Shards players use, about as many as they use, before any chosen by score.
  if (shardChoice !== "none" && players) {
    for (const s of players.shards ?? []) {
      // Tauforged and usual shards have the same effects; use the kind the player allowed.
      const plain = s.shardId.replace(/^tauforged-/, "");
      const shardId =
        shardChoice === "tauforged" && catalog.shards.has(`tauforged-${plain}`)
          ? `tauforged-${plain}`
          : plain;
      if (!catalog.shards.get(shardId)?.effects.some((e) => e.id === s.effectId)) continue;
      for (let n = 0; n < Math.round(s.perBuild); n++) {
        const slotId = emptyShardSlot();
        if (!slotId) break;
        configuration = setShard(configuration, slotId, { shardId, effectId: s.effectId });
        added.addedShards.push({ shardId, effectId: s.effectId });
        added.popular[`${shardId}|${s.effectId}`] = s.perBuild;
      }
    }
  }

  if (shardChoice !== "none") {
    const pool = [...catalog.shards.values()]
      .filter((s) => shardChoice === "tauforged" || !s.tauforged)
      // On a tie the first one wins: a player who has Tauforged shards wants them used.
      .sort((a, b) => Number(b.tauforged) - Number(a.tauforged))
      .flatMap((s) => s.effects.map((e) => ({ shardId: s.id, effectId: e.id })));
    for (const slotId of SHARD_SLOTS) {
      if (configuration.shards.some((x) => x.slotId === slotId && x.shardId)) continue;
      let best: {
        c: BuildConfiguration;
        score: number;
        level: number;
        p: (typeof pool)[0];
      } | null = null;
      for (const p of pool) {
        const c = setShard(configuration, slotId, p);
        const result = calculateBuild({ ...input, configuration: c }, catalog);
        if (!result.valid) continue;
        const score = judge(result, c);
        const level = survivableLevel(warframe, result).level;
        if (!best || score > best.score || (score === best.score && level > best.level))
          best = { c, score, level, p };
      }
      if (!best) break;
      configuration = best.c;
      added.addedShards.push(best.p);
    }
  }

  if (options.arcanes) {
    const fromPlayers = (players?.arcanes ?? []).filter((a) => a.share >= PLAYER_ARCANE_SHARE);
    for (const pick of [...fromPlayers, ...ARCANE_PICKS[goal]]) {
      const arcane = catalog.arcanes.get(pick.id);
      if (!arcane || configuration.arcanes.some((a) => a.arcaneId === arcane.id)) continue;
      const free = ARCANE_SLOTS.find(
        (slotId) => !configuration.arcanes.some((a) => a.slotId === slotId && a.arcaneId),
      );
      if (!free) break;
      configuration = setArcane(configuration, free, arcane.id, arcane.maxRank);
      added.addedArcanes.push(arcane.id);
      if ("share" in pick) added.popular[arcane.id] = pick.share;
    }
  }

  const result = calculateBuild({ ...input, configuration }, catalog);
  if (!result.valid) return null;
  return {
    configuration,
    result,
    score: scoreBuild(result, goal).score,
    value: judge(result, configuration),
    added,
  };
}

// Not Pick<>: this file has its own Pick.
type Extras = {
  addedShards: MadeBuild["addedShards"];
  addedArcanes: string[];
  popular: MadeBuild["popular"];
};

function toMade(
  configuration: BuildConfiguration,
  result: BuildCalculationResult,
  score: number,
  picks: Pick[],
): MadeBuild {
  return {
    configuration,
    score,
    forma: result.forma.total,
    capacityLeft: result.capacity.remaining,
    added: picks.filter((p) => !p.kept).map((p) => p.mod.id),
    addedShards: [],
    addedArcanes: [],
    learned: false,
    popular: {},
  };
}
