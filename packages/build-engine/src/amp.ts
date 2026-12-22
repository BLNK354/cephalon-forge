import {
  AMP_BASE_ENERGY,
  type AmpAttack,
  type AmpPart,
  type BuildConfiguration,
  type DamageType,
  type FocusSchool,
  type OperatorArcane,
} from "@cephalon-forge/shared";
import { RULES, type RuleKey } from "./rules/registry";
import type { BuildIssue, RuleUsage } from "./types";
import { AMP_CALCULATION_VERSION } from "./version";

/*
 * Amp builds (V0.6 step 17). An Amp is a prism, a scaffold and a brace, with two Amp arcanes;
 * the build also holds the Operator's Focus school and two Operator arcanes. Amps take no mods,
 * so the numbers come from the parts, the brace, Madurai's Amp passives and the Amp arcanes.
 */

export const AMP_ARCANE_SLOTS = ["amp-1", "amp-2"] as const;
export const OPERATOR_ARCANE_SLOTS = ["operator-1", "operator-2"] as const;
const ARCANE_SLOTS: Record<string, OperatorArcane["equips"]> = {
  "amp-1": "amp",
  "amp-2": "amp",
  "operator-1": "operator",
  "operator-2": "operator",
};

/** Madurai's passives (Inner Gaze, Eternal Gaze) at max rank, from the source's node text. */
export const MADURAI_AMP_ENERGY = 0.4;
export const MADURAI_AMP_RECHARGE = 0.6;

export interface AmpCatalog {
  parts: ReadonlyMap<string, AmpPart>;
  arcanes: ReadonlyMap<string, OperatorArcane>;
  schools: ReadonlyMap<string, FocusSchool>;
}

export interface AmpEngineInput {
  /** The prism: the build's item. */
  prismId: string;
  configuration: BuildConfiguration;
}

/** What an Amp arcane changes, as fractions (+60% = 0.6). */
export interface AmpArcaneBonuses {
  criticalChance: number;
  statusChance: number;
  criticalDamage: number;
  damage: number;
  fireRate: number;
  energyRegen: number;
  efficiency: number;
  /** Virtuos Forge, Spike, Surge, Trojan: share of Void damage turned into this type. */
  convert: { type: DamageType; share: number } | null;
}

export interface AmpArcaneResult {
  slotId: string;
  arcane: OperatorArcane;
  rank: number;
  text: string;
  /** Whether the numbers count it (Amp arcanes with a number the engine knows). */
  counted: boolean;
}

export interface AmpAttackResult {
  name: string;
  damage: Partial<Record<DamageType, number>>;
  /** Per hit, before critical hits. */
  total: number;
  multishot: number;
  criticalChance: number;
  criticalMultiplier: number;
  statusChance: number;
  range: number | null;
}

export interface AmpFireResult {
  mode: "prism" | "scaffold";
  part: AmpPart;
  trigger: string;
  shotsPerSecond: number;
  energyPerShot: number;
  attacks: AmpAttackResult[];
  /** Every hit of one shot, times multishot, before critical hits. */
  shotDamage: number;
  /** The same, averaged over critical hits. */
  averageShot: number;
  /** Per second while firing. */
  burstDps: number;
  /** Seconds of firing before the Amp runs dry. */
  fireTime: number;
  /** Per second over a full drain and recharge. */
  sustainedDps: number;
}

export interface AmpResult {
  valid: boolean;
  errors: BuildIssue[];
  warnings: BuildIssue[];
  prism: AmpPart;
  scaffold: AmpPart;
  brace: AmpPart;
  school: FocusSchool | null;
  energy: { pool: number; rechargeDelay: number; rechargeRate: number };
  fires: AmpFireResult[];
  arcanes: AmpArcaneResult[];
  rules: RuleUsage[];
  calculationVersion: string;
}

const STAT_PATTERNS: [RegExp, Exclude<keyof AmpArcaneBonuses, "convert">][] = [
  [/([\d.]+)% Critical Chance/i, "criticalChance"],
  [/([\d.]+)% Status Chance/i, "statusChance"],
  [/([\d.]+)% Critical Damage/i, "criticalDamage"],
  [/([\d.]+)% Fire Rate/i, "fireRate"],
  [/([\d.]+)% Amp Energy Regeneration/i, "energyRegen"],
  [/([\d.]+)% Amp Ammo Efficiency/i, "efficiency"],
  [/([\d.]+)% Damage/i, "damage"],
];
const CONVERT_PATTERN = /Converts ([\d.]+)% Void Damage to (\w+) Damage/i;
const DAMAGE_NAMES: Record<string, DamageType> = {
  heat: "heat",
  puncture: "puncture",
  electricity: "electricity",
  viral: "viral",
  cold: "cold",
  toxin: "toxin",
};

export function emptyAmpBonuses(): AmpArcaneBonuses {
  return {
    criticalChance: 0,
    statusChance: 0,
    criticalDamage: 0,
    damage: 0,
    fireRate: 0,
    energyRegen: 0,
    efficiency: 0,
    convert: null,
  };
}

/** An Amp arcane's text at a rank, and what it adds (null when there's no number to count). */
export function ampArcaneEffect(
  arcane: OperatorArcane,
  rank: number,
): { text: string; bonus: Partial<AmpArcaneBonuses> | null } {
  const lines = arcane.rankDescriptions[Math.min(rank, arcane.maxRank)] ?? [];
  const text = lines.join(" ");
  if (arcane.equips !== "amp") return { text, bonus: null };
  const convert = text.match(CONVERT_PATTERN);
  if (convert) {
    const type = DAMAGE_NAMES[convert[2]!.toLowerCase()];
    return type
      ? { text, bonus: { convert: { type, share: Number(convert[1]) / 100 } } }
      : { text, bonus: null };
  }
  for (const [pattern, stat] of STAT_PATTERNS) {
    const m = text.match(pattern);
    if (m) return { text, bonus: { [stat]: Number(m[1]) / 100 } };
  }
  return { text, bonus: null };
}

const pick = (list: AmpPart[], kind: AmpPart["part"], mote: boolean) =>
  list
    .filter((p) => p.part === kind && p.mote === mote)
    .sort((a, b) => a.name.localeCompare(b.name))[0];

/** A new Amp build for a prism: the Mote Amp's own parts, or the first scaffold and brace. */
export function createAmpConfiguration(prism: AmpPart, catalog: AmpCatalog): BuildConfiguration {
  const parts = [...catalog.parts.values()];
  return {
    orokinReactor: false,
    slots: [],
    shards: [],
    arcanes: [...AMP_ARCANE_SLOTS, ...OPERATOR_ARCANE_SLOTS].map((slotId) => ({
      slotId,
      arcaneId: null,
      rank: 0,
    })),
    amp: {
      scaffold: pick(parts, "scaffold", prism.mote)?.id ?? "",
      brace: pick(parts, "brace", prism.mote)?.id ?? "",
      focusSchool: null,
    },
  };
}

const KIND_LABEL = { prism: "prism", scaffold: "scaffold", brace: "brace" } as const;

function choosePart(
  id: string | undefined,
  kind: "scaffold" | "brace",
  prism: AmpPart,
  catalog: AmpCatalog,
  errors: BuildIssue[],
): AmpPart {
  const fallback = pick([...catalog.parts.values()], kind, prism.mote)!;
  if (!id) {
    errors.push({ code: "MISSING_PART", message: `Choose the Amp's ${KIND_LABEL[kind]}.` });
    return fallback;
  }
  const part = catalog.parts.get(id);
  if (!part) {
    errors.push({ code: "UNKNOWN_PART", message: `Unknown Amp part "${id}".` });
    return fallback;
  }
  if (part.part !== kind) {
    errors.push({
      code: "WRONG_PART",
      message: `${part.name} isn't a ${KIND_LABEL[kind]}.`,
    });
    return fallback;
  }
  if (part.mote !== prism.mote) {
    errors.push({
      code: "MOTE_AMP",
      message: prism.mote
        ? "The Mote Amp comes built: it only takes its own scaffold and brace."
        : `${part.name} only goes on the Mote Amp.`,
    });
    return fallback;
  }
  return part;
}

function attackResult(a: AmpAttack, brace: AmpPart, bonuses: AmpArcaneBonuses): AmpAttackResult {
  const damage: Partial<Record<DamageType, number>> = {};
  const scale = 1 + bonuses.damage;
  for (const [type, value] of Object.entries(a.damage) as [DamageType, number][]) {
    if (type === "void" && bonuses.convert) {
      const moved = value * bonuses.convert.share;
      damage[bonuses.convert.type] = (damage[bonuses.convert.type] ?? 0) + moved * scale;
      if (value - moved > 0) damage.void = (damage.void ?? 0) + (value - moved) * scale;
    } else {
      damage[type] = (damage[type] ?? 0) + value * scale;
    }
  }
  const total = Object.values(damage).reduce((s, v) => s + (v ?? 0), 0);
  return {
    name: a.name,
    damage,
    total,
    multishot: a.multishot,
    criticalChance:
      (a.criticalChance + (brace.bonus?.criticalChance ?? 0)) * (1 + bonuses.criticalChance),
    criticalMultiplier: a.criticalMultiplier * (1 + bonuses.criticalDamage),
    statusChance: (a.statusChance + (brace.bonus?.statusChance ?? 0)) * (1 + bonuses.statusChance),
    range: a.range,
  };
}

function fireResult(
  mode: AmpFireResult["mode"],
  part: AmpPart,
  brace: AmpPart,
  bonuses: AmpArcaneBonuses,
  energy: AmpResult["energy"],
): AmpFireResult | null {
  const fire = part.fire;
  if (!fire) return null;
  const attacks = fire.attacks.map((a) => attackResult(a, brace, bonuses));
  const shotDamage = attacks.reduce((s, a) => s + a.total * a.multishot, 0);
  const averageShot = attacks.reduce(
    (s, a) => s + a.total * a.multishot * (1 + a.criticalChance * (a.criticalMultiplier - 1)),
    0,
  );
  const baseRate = fire.chargeTime ? 1 / fire.chargeTime : fire.fireRate;
  const shotsPerSecond = baseRate * (1 + bonuses.fireRate);
  const energyPerShot = fire.energyCost * Math.max(0, 1 - bonuses.efficiency);
  const burstDps = averageShot * shotsPerSecond;
  const drain = energyPerShot * shotsPerSecond;
  const fireTime = drain > 0 ? energy.pool / drain : Infinity;
  const recharge = energy.rechargeDelay + energy.pool / energy.rechargeRate;
  const sustainedDps = Number.isFinite(fireTime)
    ? (burstDps * fireTime) / (fireTime + recharge)
    : burstDps;
  return {
    mode,
    part,
    trigger: fire.trigger,
    shotsPerSecond,
    energyPerShot,
    attacks,
    shotDamage,
    averageShot,
    burstDps,
    fireTime,
    sustainedDps,
  };
}

/** Works out an Amp build: its parts, energy, damage numbers and arcanes. */
export function calculateAmpBuild(input: AmpEngineInput, catalog: AmpCatalog): AmpResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rules = new Set<RuleKey>(["ampParts", "ampEnergy", "ampDamage"]);
  const config = input.configuration;

  let prism = catalog.parts.get(input.prismId);
  if (!prism || prism.part !== "prism") {
    errors.push({ code: "WRONG_PRISM", message: `"${input.prismId}" isn't an Amp prism.` });
    prism = pick([...catalog.parts.values()], "prism", false)!;
  }
  const scaffold = choosePart(config.amp?.scaffold, "scaffold", prism, catalog, errors);
  const brace = choosePart(config.amp?.brace, "brace", prism, catalog, errors);

  if (config.slots.some((s) => s.modId) || config.shards.some((s) => s.shardId)) {
    errors.push({ code: "NO_MODS", message: "Amps take no mods or Archon Shards." });
  }
  if (config.weaponParts || config.modular || config.riven) {
    errors.push({ code: "NOT_AN_AMP_PART", message: "That part doesn't go on an Amp." });
  }

  let school: FocusSchool | null = null;
  const schoolId = config.amp?.focusSchool ?? null;
  if (schoolId) {
    school = catalog.schools.get(schoolId) ?? null;
    if (!school)
      errors.push({ code: "UNKNOWN_SCHOOL", message: `Unknown Focus school "${schoolId}".` });
  }

  const bonuses = emptyAmpBonuses();
  const arcanes: AmpArcaneResult[] = [];
  const used = new Set<string>();
  for (const slot of config.arcanes) {
    const equips = ARCANE_SLOTS[slot.slotId];
    if (!equips) {
      errors.push({ code: "UNKNOWN_SLOT", message: `Unknown arcane slot "${slot.slotId}".` });
      continue;
    }
    if (!slot.arcaneId) continue;
    const arcane = catalog.arcanes.get(slot.arcaneId);
    if (!arcane) {
      errors.push({
        code: "UNKNOWN_ARCANE",
        message: `Unknown arcane "${slot.arcaneId}".`,
        slotId: slot.slotId,
      });
      continue;
    }
    if (arcane.equips !== equips) {
      errors.push({
        code: "WRONG_ARCANE",
        message: `${arcane.name} is ${arcane.equips === "amp" ? "an Amp" : "an Operator"} arcane.`,
        slotId: slot.slotId,
      });
      continue;
    }
    if (used.has(arcane.id)) {
      errors.push({
        code: "DUPLICATE_ARCANE",
        message: `${arcane.name} is equipped twice.`,
        slotId: slot.slotId,
      });
      continue;
    }
    used.add(arcane.id);
    if (slot.rank > arcane.maxRank) {
      errors.push({
        code: "RANK_TOO_HIGH",
        message: `${arcane.name} goes up to rank ${arcane.maxRank}.`,
        slotId: slot.slotId,
      });
    }
    const rank = Math.min(slot.rank, arcane.maxRank);
    const effect = ampArcaneEffect(arcane, rank);
    if (effect.bonus) {
      rules.add("ampArcanes");
      const { convert, ...numbers } = effect.bonus;
      for (const [k, v] of Object.entries(numbers) as [keyof typeof numbers, number][]) {
        bonuses[k] += v;
      }
      if (convert) {
        if (bonuses.convert) {
          warnings.push({
            code: "TWO_CONVERSIONS",
            message: "Only the first Void conversion arcane is counted.",
            slotId: slot.slotId,
          });
        } else bonuses.convert = convert;
      }
    }
    arcanes.push({ slotId: slot.slotId, arcane, rank, text: effect.text, counted: !!effect.bonus });
  }

  const madurai = school?.id === "madurai";
  const b = brace.bonus;
  const energy = {
    pool: (AMP_BASE_ENERGY.pool + (b?.energy ?? 0)) * (madurai ? 1 + MADURAI_AMP_ENERGY : 1),
    rechargeDelay: Math.max(0, AMP_BASE_ENERGY.rechargeDelay + (b?.rechargeDelay ?? 0)),
    rechargeRate:
      (AMP_BASE_ENERGY.rechargeRate + (b?.rechargeRate ?? 0)) *
      (1 + (madurai ? MADURAI_AMP_RECHARGE : 0) + bonuses.energyRegen),
  };

  const fires = [
    fireResult("prism", prism, brace, bonuses, energy),
    fireResult("scaffold", scaffold, brace, bonuses, energy),
  ].filter((f): f is AmpFireResult => f !== null);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    prism,
    scaffold,
    brace,
    school,
    energy,
    fires,
    arcanes,
    rules: [...rules].map((key) => ({
      ruleId: RULES[key].id,
      summary: RULES[key].summary,
      status: RULES[key].status,
    })),
    calculationVersion: AMP_CALCULATION_VERSION,
  };
}

/** What the Amp maker aims for: one fire mode or both, while firing or over time. */
export interface AmpMakerGoal {
  fire: "prism" | "scaffold" | "both";
  metric: "burst" | "sustained";
}

export interface AmpMakerResult {
  prismId: string;
  configuration: BuildConfiguration;
  score: number;
  result: AmpResult;
}

/** The goal's number for a worked-out Amp. */
export function ampScore(result: AmpResult, goal: AmpMakerGoal): number {
  const value = (f: AmpFireResult) => (goal.metric === "burst" ? f.burstDps : f.sustainedDps);
  return result.fires
    .filter((f) => goal.fire === "both" || f.mode === goal.fire)
    .reduce((s, f) => s + value(f), 0);
}

/**
 * The strongest Amps for a goal: every scaffold, brace and pair of Amp arcanes (at max rank)
 * tried on the given prism, or on every prism. The Operator's school and arcanes are kept
 * from `base`. Mote parts are only tried on the Mote Amp.
 */
export function makeAmpBuilds(
  catalog: AmpCatalog,
  goal: AmpMakerGoal,
  options: { prismId?: string; base?: BuildConfiguration; limit?: number } = {},
): AmpMakerResult[] {
  const parts = [...catalog.parts.values()];
  const prisms = options.prismId
    ? parts.filter((p) => p.id === options.prismId && p.part === "prism")
    : parts.filter((p) => p.part === "prism" && !p.mote);
  const ampArcanes = [...catalog.arcanes.values()]
    .filter((a) => a.equips === "amp" && ampArcaneEffect(a, a.maxRank).bonus)
    // Conversions don't change damage numbers without enemies.
    .filter((a) => !ampArcaneEffect(a, a.maxRank).bonus?.convert);
  const pairs: (OperatorArcane | null)[][] = [[null, null]];
  for (let i = 0; i < ampArcanes.length; i++) {
    for (let j = i + 1; j < ampArcanes.length; j++) pairs.push([ampArcanes[i]!, ampArcanes[j]!]);
  }
  const operatorSlots = (options.base?.arcanes ?? []).filter((s) =>
    (OPERATOR_ARCANE_SLOTS as readonly string[]).includes(s.slotId),
  );
  const focusSchool = options.base?.amp?.focusSchool ?? null;

  const results: AmpMakerResult[] = [];
  for (const prism of prisms) {
    const scaffolds = parts.filter((p) => p.part === "scaffold" && p.mote === prism.mote);
    const braces = parts.filter((p) => p.part === "brace" && p.mote === prism.mote);
    let best: AmpMakerResult | null = null;
    for (const scaffold of scaffolds) {
      // The scaffold doesn't change prism numbers: skip the rest when only the prism counts.
      if (goal.fire === "prism" && scaffold !== scaffolds[0]) continue;
      for (const brace of braces) {
        for (const pair of pairs) {
          const configuration: BuildConfiguration = {
            orokinReactor: false,
            slots: [],
            shards: [],
            arcanes: [
              ...AMP_ARCANE_SLOTS.map((slotId, i) => ({
                slotId,
                arcaneId: pair[i]?.id ?? null,
                rank: pair[i]?.maxRank ?? 0,
              })),
              ...OPERATOR_ARCANE_SLOTS.map(
                (slotId) =>
                  operatorSlots.find((s) => s.slotId === slotId) ?? {
                    slotId,
                    arcaneId: null,
                    rank: 0,
                  },
              ),
            ],
            amp: { scaffold: scaffold.id, brace: brace.id, focusSchool },
          };
          const result = calculateAmpBuild({ prismId: prism.id, configuration }, catalog);
          if (!result.valid) continue;
          const score = ampScore(result, goal);
          if (!best || score > best.score + 1e-9) {
            best = { prismId: prism.id, configuration, score, result };
          }
        }
      }
    }
    if (best) results.push(best);
  }
  return results.sort((a, b) => b.score - a.score).slice(0, options.limit ?? results.length);
}
