import {
  isMeleeSlot,
  RIVEN_MOD_ID,
  weaponArcaneFits,
  type BuildConfiguration,
  type ModularWeaponKind,
  type Weapon,
  type WeaponBuildGoal,
  type WeaponMod,
  type WeaponSlot,
} from "@cephalon-forge/shared";
import { PLAYER_BONUS, type WeaponGoalStats } from "./community";
import { weaponArcaneSlots } from "./equipment";
import { modFamily } from "./families";
import { MODULAR_ARCANE_SLOT } from "./modular-weapon";
import { playerMods } from "./variants";
import { arrangeMods, drainIn, type ArrangePick } from "./generate";
import type { SlotKind } from "./slots";
import {
  calculateWeaponBuild,
  isWeaponModPickable,
  weaponSlotLayout,
  type WeaponCalculationResult,
  type WeaponCatalog,
  type WeaponEngineInput,
  type WeaponSlotKind,
} from "./weapon";
import { weaponRankEffects } from "./weapon-effects";
import { SCORE_COMBO, scoreWeaponResult, weaponBaseline } from "./weapon-score";

/*
 * The weapon build maker: whole weapon builds for a goal, within a Forma limit.
 *
 * It works like the Warframe one (generate.ts): add the mod that raises the goal score most,
 * then swap mods for better ones until nothing helps, with Forma where it saves the most
 * capacity. Melee builds also get the stance that gives the most capacity. A Riven the
 * player typed in is one of the mods it may choose. Every build is checked by
 * calculateWeaponBuild, so nothing it returns breaks a rule the editor knows.
 */

export interface MadeWeaponBuild {
  configuration: BuildConfiguration;
  score: number;
  forma: number;
  capacityLeft: number;
  /** Mods it chose ("riven" for the player's Riven), not counting the ones the player kept. */
  added: string[];
  /** Arcanes it put in an empty arcane slot. */
  addedArcanes: string[];
  /** Mods and arcanes it chose that liked player builds use, with their share. */
  popular: Record<string, number>;
}

export interface MakeWeaponBuildsOptions {
  maxForma: number;
  /** Keep the mods in the current build, at their ranks. */
  keepMods?: boolean;
  /** Mods the player doesn't have. */
  exclude?: ReadonlySet<string>;
  /** Mods every build must have, at max rank. Ones that can't go on this weapon are skipped. */
  include?: readonly string[];
  /** Fill an empty arcane slot with this site's pick for the goal. */
  arcanes?: boolean;
  /**
   * What liked player builds for this weapon and goal use. Used only when `ready`: popular
   * mods get bonus points while choosing, and popular arcanes come first.
   */
  players?: WeaponGoalStats;
}

/** Share of counted builds an arcane needs before the maker prefers it. */
const PLAYER_ARCANE_SHARE = 0.25;

/*
 * Arcanes for each weapon kind and goal. Weapon arcanes work when something happens in a
 * mission (a kill, a weak point hit), which isn't calculated, so these are this site's own
 * picks, in order. Each says why, in the player's words.
 */
type ArcanePick = { id: string; why: string };
const MERCILESS = (slot: string): ArcanePick => ({
  id: `${slot}-merciless`,
  why: "up to +360% damage and +30% reload speed from kills",
});
const DEADHEAD = (slot: string): ArcanePick => ({
  id: `${slot}-deadhead`,
  why: "up to +360% damage from weak point kills, and less recoil",
});

export const WEAPON_ARCANE_PICKS: Record<WeaponSlot, Record<WeaponBuildGoal, ArcanePick[]>> = {
  primary: {
    sustained: [MERCILESS("primary"), DEADHEAD("primary")],
    burst: [DEADHEAD("primary"), MERCILESS("primary")],
    critical: [MERCILESS("primary"), DEADHEAD("primary")],
    status: [
      { id: "primary-crux", why: "up to +300% status chance from weak point hits" },
      MERCILESS("primary"),
    ],
    comfort: [
      MERCILESS("primary"),
      { id: "fractalized-reset", why: "+240% reload speed after casting an ability" },
    ],
  },
  secondary: {
    sustained: [MERCILESS("secondary"), DEADHEAD("secondary")],
    burst: [DEADHEAD("secondary"), MERCILESS("secondary")],
    critical: [
      { id: "secondary-enervate", why: "critical chance that builds up as you hit" },
      MERCILESS("secondary"),
    ],
    status: [
      { id: "secondary-encumber", why: "a 24% chance for a second random status effect" },
      MERCILESS("secondary"),
    ],
    comfort: [MERCILESS("secondary"), DEADHEAD("secondary")],
  },
  melee: {
    sustained: [
      { id: "melee-duplicate", why: "base critical hits strike a second time" },
      { id: "melee-crescendo", why: "finisher kills raise your starting combo" },
    ],
    burst: [
      { id: "melee-animosity", why: "up to +420% heavy attack critical chance from hits" },
      { id: "melee-crescendo", why: "finisher kills raise your starting combo" },
    ],
    critical: [
      { id: "melee-duplicate", why: "base critical hits strike a second time" },
      { id: "melee-animosity", why: "up to +420% heavy attack critical chance from hits" },
    ],
    status: [
      { id: "melee-influence", why: "spreads elemental status effects to nearby enemies" },
      { id: "melee-duplicate", why: "base critical hits strike a second time" },
    ],
    comfort: [
      { id: "melee-crescendo", why: "finisher kills raise your starting combo" },
      { id: "melee-fortification", why: "+210 Armor from melee kills" },
    ],
  },
  // Arch weapons' arcane slots aren't built yet.
  "arch-gun": { sustained: [], burst: [], critical: [], status: [], comfort: [] },
  "arch-melee": { sustained: [], burst: [], critical: [], status: [], comfort: [] },
};

/** Kitgun and Zaw arcanes, for a Kitgun's or Zaw's own arcane slot (gilded only). */
export const MODULAR_ARCANE_PICKS: Record<
  ModularWeaponKind,
  Record<WeaponBuildGoal, ArcanePick[]>
> = {
  kitgun: {
    sustained: [
      { id: "pax-seeker", why: "headshot kills send seeking projectiles at nearby heads" },
    ],
    burst: [{ id: "pax-seeker", why: "headshot kills send seeking projectiles at nearby heads" }],
    critical: [
      { id: "pax-seeker", why: "headshot kills send seeking projectiles at nearby heads" },
    ],
    status: [{ id: "residual-viremia", why: "kills can leave toxic pools that hurt enemies" }],
    comfort: [{ id: "pax-soar", why: "better accuracy and less recoil while airborne" }],
  },
  zaw: {
    sustained: [{ id: "exodia-triumph", why: "+50% combo count chance" }],
    burst: [{ id: "exodia-triumph", why: "+50% combo count chance" }],
    critical: [{ id: "exodia-triumph", why: "+50% combo count chance" }],
    status: [
      { id: "exodia-force", why: "status effects can deal 200% weapon damage around the target" },
    ],
    comfort: [{ id: "exodia-might", why: "finisher kills can give +30% life steal" }],
  },
};

/** A mod the maker can place: a weapon mod, or the player's Riven. */
interface WeaponPick extends ArrangePick {
  mod: { id: string; name: string; polarity: WeaponMod["polarity"]; baseDrain: number };
  kept: boolean;
  locked: boolean;
}

/** The maker's slot kinds: a stance goes where arrangeMods puts auras. */
const asArrangeKind = (kind: WeaponSlotKind): SlotKind => (kind === "stance" ? "aura" : kind);

const family = (p: WeaponPick) => (p.mod.id === RIVEN_MOD_ID ? RIVEN_MOD_ID : modFamily(p.mod));

/** The player's Riven as a pick. Its drain already includes its rank, as the editor counts it. */
function rivenPick(
  configuration: BuildConfiguration,
  weapon: Weapon,
  kept: boolean,
): WeaponPick | null {
  const riven = configuration.riven;
  if (!riven) return null;
  return {
    mod: {
      id: RIVEN_MOD_ID,
      name: `${weapon.familyName} Riven`,
      polarity: riven.polarity,
      baseDrain: riven.drain - riven.rank,
    },
    rank: riven.rank,
    kind: "normal",
    kept,
    locked: kept,
  };
}

/** How the maker ranks builds: the goal score before rounding. */
function judge(
  result: WeaponCalculationResult,
  baseline: WeaponCalculationResult,
  goal: WeaponBuildGoal,
) {
  return scoreWeaponResult(result, baseline, goal);
}

/** Raw damage per second, to choose mods for slots the score has no more use for. */
function damagePerSecond(result: WeaponCalculationResult): number {
  if (isMeleeSlot(result.equipment)) return result.numbers.averageShot * result.stats.fireRate;
  return result.numbers.sustainedDps ?? result.numbers.burstDps ?? 0;
}

interface Search {
  kept: WeaponPick[];
  candidates: WeaponPick[];
  baseline: WeaponCalculationResult;
  players: WeaponGoalStats | undefined;
  /** Mod id → share of liked player builds that use it. */
  popularMods: Map<string, number>;
}

function searchFor(
  input: WeaponEngineInput,
  catalog: WeaponCatalog,
  weapon: Weapon,
  goal: WeaponBuildGoal,
  options: MakeWeaponBuildsOptions,
): Search {
  const layout = weaponSlotLayout(weapon);
  const room = (kind: WeaponSlotKind) => layout.filter((s) => s.kind === kind).length;
  const kept: WeaponPick[] = [];
  if (options.keepMods) {
    const kinds = new Map(layout.map((s) => [s.slotId, s.kind]));
    for (const s of input.configuration.slots) {
      const kind = kinds.get(s.slotId);
      if (!s.modId || !kind) continue;
      if (s.modId === RIVEN_MOD_ID) {
        const riven = rivenPick(input.configuration, weapon, true);
        if (riven) kept.push(riven);
        continue;
      }
      const mod = catalog.weaponMods.get(s.modId);
      if (mod) {
        kept.push({ mod, rank: s.rank, kind: asArrangeKind(kind), kept: true, locked: true });
      }
    }
  }
  for (const id of options.include ?? []) {
    const mod = catalog.weaponMods.get(id);
    if (!mod || kept.some((p) => family(p) === modFamily(mod))) continue;
    const kind = (["stance", "exilus", "normal"] as const).find(
      (k) =>
        isWeaponModPickable(mod, k, weapon) &&
        kept.filter((p) => p.kind === asArrangeKind(k)).length < room(k),
    );
    if (kind) {
      kept.push({ mod, rank: mod.maxRank, kind: asArrangeKind(kind), kept: false, locked: true });
    }
  }
  const keptFamilies = new Set(kept.map(family));
  const players = options.players?.ready ? options.players : undefined;
  const popularMods = new Map((players?.mods ?? []).map((m) => [m.id, m.share]));

  const candidates: WeaponPick[] = [];
  for (const mod of playerMods(catalog.weaponMods.values())) {
    if (options.exclude?.has(mod.id)) continue;
    if (keptFamilies.has(modFamily(mod))) continue;
    for (const kind of ["stance", "exilus", "normal"] as const) {
      if (room(kind) === 0 || !isWeaponModPickable(mod, kind, weapon)) continue;
      // Stances are chosen for capacity. Other mods only help if the score can see them,
      // unless players use them.
      if (
        kind !== "stance" &&
        weaponRankEffects(mod, mod.maxRank, weapon.type).effects.length === 0 &&
        !popularMods.has(mod.id)
      )
        continue;
      candidates.push({
        mod,
        rank: mod.maxRank,
        kind: asArrangeKind(kind),
        kept: false,
        locked: false,
      });
    }
  }
  if (!keptFamilies.has(RIVEN_MOD_ID)) {
    const riven = rivenPick(input.configuration, weapon, false);
    if (riven) candidates.push(riven);
  }
  // Same order every time, so the same request makes the same builds.
  candidates.sort((a, b) => a.mod.id.localeCompare(b.mod.id) || a.kind.localeCompare(b.kind));
  return {
    kept,
    candidates,
    baseline: weaponBaseline(weapon, input, catalog),
    players,
    popularMods,
  };
}

/** Makes one build for a goal with at most `budget` Forma. */
function makeOne(
  input: WeaponEngineInput,
  catalog: WeaponCatalog,
  weapon: Weapon,
  goal: WeaponBuildGoal,
  search: Search,
  budget: number,
) {
  const layout = weaponSlotLayout(weapon).map((s) => ({ ...s, kind: asArrangeKind(s.kind) }));
  const room = (kind: SlotKind) => layout.filter((s) => s.kind === kind).length;
  const build = (picks: WeaponPick[], forma = budget) => {
    const configuration = { ...input.configuration, slots: arrangeMods(layout, picks, forma) };
    const result = calculateWeaponBuild(
      { ...input, configuration, comboMultiplier: SCORE_COMBO },
      catalog,
    );
    const ok = result.valid && result.forma.total <= forma;
    const score = judge(result, search.baseline, goal);
    // Popular mods count a little extra while choosing; the shown score never includes it.
    const bonus = picks.reduce(
      (sum, p) => sum + (search.popularMods.get(p.mod.id) ?? 0) * PLAYER_BONUS,
      0,
    );
    return { configuration, result, ok, value: score.exact + bonus, score: score.score };
  };
  type Built = ReturnType<typeof build>;
  const better = (a: Built, b: Built) =>
    b.value - a.value || b.result.capacity.remaining - a.result.capacity.remaining;

  let picks = [...search.kept];
  // Kept mods can start over capacity or the Forma limit: take out the one whose loss costs
  // least until it fits. Mods asked for stay.
  while (!build(picks).ok) {
    const fewer = picks
      .map((p, i) =>
        p.locked && !p.kept ? null : { b: build(picks.filter((_, j) => j !== i)), i },
      )
      .filter((x) => x !== null)
      .sort((x, y) => Number(y.b.ok) - Number(x.b.ok) || y.b.value - x.b.value || x.i - y.i)[0];
    if (!fewer) break;
    picks = picks.filter((_, j) => j !== fewer.i);
  }

  // A stance adds nothing to a score, but its capacity pays for everything else.
  if (room("aura") > 0 && !picks.some((p) => p.kind === "aura")) {
    const slot = layout.find((s) => s.kind === "aura")?.defaultPolarity ?? null;
    const stance = search.candidates
      .filter((c) => c.kind === "aura")
      .map((c) => ({ c, b: build([...picks, c]) }))
      .filter((x) => x.b.ok)
      .sort(
        (x, y) =>
          drainIn(x.c, slot) - drainIn(y.c, slot) ||
          better(x.b, y.b) ||
          x.c.mod.id.localeCompare(y.c.mod.id),
      )[0];
    if (stance) picks.push(stance.c);
  }

  let current = build(picks);
  const families = () => new Set(picks.map(family));
  const open = (kind: SlotKind) => picks.filter((p) => p.kind === kind).length < room(kind);
  const mods = search.candidates.filter((c) => c.kind !== "aura");

  for (let round = 0; round < 6; round++) {
    let changed = false;
    for (let step = 0; step < 10; step++) {
      const taken = families();
      let best: { picks: WeaponPick[]; b: Built } | null = null;
      for (const c of mods) {
        if (taken.has(family(c)) || !open(c.kind)) continue;
        const next = [...picks, c];
        const b = build(next);
        if (!b.ok || b.value <= current.value + 1e-9) continue;
        if (!best || better(best.b, b) > 0) best = { picks: next, b };
      }
      if (!best) break;
      picks = best.picks;
      current = best.b;
      changed = true;
    }
    let best: { picks: WeaponPick[]; b: Built } | null = null;
    for (const [i, old] of picks.entries()) {
      if (old.locked || old.kind === "aura") continue;
      const others = picks.filter((_, j) => j !== i);
      const taken = new Set(others.map(family));
      for (const c of mods) {
        if (c.kind !== old.kind || taken.has(family(c)) || c.mod.id === old.mod.id) continue;
        const next = [...others, c];
        const b = build(next);
        if (!b.ok || b.value <= current.value + 1e-9) continue;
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

  // Slots the score has no more use for still get a mod: the one that adds the most damage
  // without lowering the score, so a build never comes back with slots it could fill.
  for (let step = 0; step < 10; step++) {
    const taken = families();
    let best: { picks: WeaponPick[]; b: Built; dps: number } | null = null;
    for (const c of mods) {
      if (taken.has(family(c)) || !open(c.kind)) continue;
      const next = [...picks, c];
      const b = build(next);
      if (!b.ok || b.value < current.value - 1e-9) continue;
      const dps = damagePerSecond(b.result);
      if (!best || dps > best.dps || (dps === best.dps && better(best.b, b) > 0))
        best = { picks: next, b, dps };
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

/** Puts this site's arcane pick for the goal in an empty arcane slot. */
function addArcane(
  configuration: BuildConfiguration,
  catalog: WeaponCatalog,
  weapon: Weapon,
  goal: WeaponBuildGoal,
  players: WeaponGoalStats | undefined,
): { configuration: BuildConfiguration; added: string[]; popular: Record<string, number> } {
  const free = weaponArcaneSlots(weapon).filter(
    (slotId) => !configuration.arcanes.some((a) => a.slotId === slotId && a.arcaneId),
  );
  const added: string[] = [];
  const popular: Record<string, number> = {};
  let arcanes = configuration.arcanes;
  // What players use comes before this site's picks.
  const fromPlayers = (players?.arcanes ?? []).filter((a) => a.share >= PLAYER_ARCANE_SHARE);
  for (const slotId of free) {
    const own = slotId === MODULAR_ARCANE_SLOT;
    // Kitgun and Zaw arcanes need a gilded weapon.
    if (own && (!weapon.modular || configuration.weaponParts?.gilded === false)) continue;
    const sitePicks = own
      ? MODULAR_ARCANE_PICKS[weapon.modular!.kind][goal]
      : WEAPON_ARCANE_PICKS[weapon.slot][goal];
    for (const pick of [...fromPlayers, ...sitePicks]) {
      const arcane = catalog.weaponArcanes.get(pick.id);
      if (!arcane || !weaponArcaneFits(arcane, weapon)) continue;
      if (Boolean(arcane.modular) !== own) continue;
      if (arcanes.some((a) => a.arcaneId === arcane.id)) continue;
      arcanes = [
        ...arcanes.filter((a) => a.slotId !== slotId),
        { slotId, arcaneId: arcane.id, rank: arcane.maxRank },
      ];
      added.push(arcane.id);
      if ("share" in pick) popular[arcane.id] = pick.share;
      break;
    }
  }
  return { configuration: { ...configuration, arcanes }, added, popular };
}

/**
 * Makes up to three weapon builds for a goal: the best within the Forma limit, then with
 * about half as much Forma, and with none. Builds with the same mods are shown once.
 */
export function makeWeaponBuilds(
  input: WeaponEngineInput,
  catalog: WeaponCatalog,
  goal: WeaponBuildGoal,
  options: MakeWeaponBuildsOptions,
): MadeWeaponBuild[] {
  const weapon = catalog.weapons.get(input.weaponId);
  if (!weapon) return [];
  const maxForma = Math.max(0, Math.floor(options.maxForma));
  const search = searchFor(input, catalog, weapon, goal, options);
  const made: MadeWeaponBuild[] = [];
  const seen = new Set<string>();
  for (const budget of [...new Set([maxForma, Math.floor(maxForma / 2), 0])]) {
    const b = makeOne(input, catalog, weapon, goal, search, budget);
    if (!b.ok) continue;
    const key = b.picks
      .map((p) => `${p.mod.id}:${p.rank}`)
      .sort()
      .join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    let configuration = b.configuration;
    let addedArcanes: string[] = [];
    let result = b.result;
    const popular: Record<string, number> = {};
    for (const p of b.picks) {
      const share = search.popularMods.get(p.mod.id);
      if (share && !p.kept) popular[p.mod.id] = share;
    }
    if (options.arcanes) {
      const withArcane = addArcane(configuration, catalog, weapon, goal, search.players);
      const check = calculateWeaponBuild(
        { ...input, configuration: withArcane.configuration, comboMultiplier: SCORE_COMBO },
        catalog,
      );
      if (check.valid) {
        configuration = withArcane.configuration;
        addedArcanes = withArcane.added;
        Object.assign(popular, withArcane.popular);
        result = check;
      }
    }
    made.push({
      configuration,
      score: judge(result, search.baseline, goal).score,
      forma: result.forma.total,
      capacityLeft: result.capacity.remaining,
      added: b.picks.filter((p) => !p.kept).map((p) => p.mod.id),
      addedArcanes,
      popular,
    });
  }
  const filled = (m: MadeWeaponBuild) => m.configuration.slots.filter((s) => s.modId).length;
  const worse = (a: MadeWeaponBuild, b: MadeWeaponBuild) =>
    filled(b) >= filled(a) &&
    b.score >= a.score &&
    b.forma <= a.forma &&
    (b.score > a.score || b.forma < a.forma || b.capacityLeft > a.capacityLeft);
  return made
    .filter((a) => !made.some((b) => b !== a && worse(a, b)))
    .sort((a, b) => b.score - a.score || filled(b) - filled(a) || a.forma - b.forma);
}
