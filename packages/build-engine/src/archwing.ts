import {
  archwingModFits,
  type Archwing,
  type ArchwingMod,
  type BuildConfiguration,
} from "@cephalon-forge/shared";
import { parseEffects, type StatId } from "./effects";
import { EQUIPMENT_KINDS } from "./equipment";
import { modFamily } from "./families";
import { countForma, type FormaCount } from "./forma";
import {
  modDrain,
  normalizeSlotPolarity,
  SETTABLE_POLARITIES,
  UMBRA,
  type SlotRelation,
} from "./polarity";
import { RULES, type RuleKey } from "./rules/registry";
import type { BuildIssue, EffectCoverage, RuleUsage } from "./types";
import { ARCHWING_CALCULATION_VERSION } from "./version";

/** Archwing data the engine needs, passed in like `CompanionCatalog`. */
export interface ArchwingCatalog {
  archwings: ReadonlyMap<string, Archwing>;
  archwingMods: ReadonlyMap<string, ArchwingMod>;
}

/**
 * Input for an Archwing calculation. The configuration is the same shape as a Warframe's:
 * `orokinReactor` is the Archwing's Reactor; `shards`, `arcanes` and `riven` must stay empty.
 */
export interface ArchwingEngineInput {
  archwingId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

export interface ArchwingSlotDefinition {
  slotId: string;
  defaultPolarity: string | null;
}

export interface ArchwingSlotResult extends ArchwingSlotDefinition {
  polarity: string | null;
  modId: string | null;
  rank: number;
  drain: number;
  relation: SlotRelation | null;
}

export type ArchwingStatId =
  | "health"
  | "shield"
  | "armor"
  | "energy"
  | "flightSpeed"
  | "abilityStrength"
  | "abilityDuration"
  | "abilityRange"
  | "abilityEfficiency";

export interface ArchwingStatLine {
  statId: ArchwingStatId;
  label: string;
  group: "survival" | "ability" | "movement";
  /** At rank 30; 1 (100%) for ability stats. */
  base: number;
  /** Sum of mod percent bonuses (+1 = +100%). */
  bonus: number;
  value: number;
  unit: "number" | "percent" | "multiplier";
}

export interface ArchwingCalculationResult {
  valid: boolean;
  archwingId: string;
  equipment: "archwing";
  capacity: { base: number; maximum: number; used: number; remaining: number };
  slots: ArchwingSlotResult[];
  forma: FormaCount;
  stats: Record<ArchwingStatId, number> & { energyCostMultiplier: number };
  statLines: ArchwingStatLine[];
  errors: BuildIssue[];
  warnings: BuildIssue[];
  coverage: EffectCoverage[];
  rules: RuleUsage[];
  calculationVersion: string;
}

const STATS: { id: ArchwingStatId; label: string; group: ArchwingStatLine["group"] }[] = [
  { id: "health", label: "Health", group: "survival" },
  { id: "shield", label: "Shields", group: "survival" },
  { id: "armor", label: "Armor", group: "survival" },
  { id: "energy", label: "Energy", group: "survival" },
  { id: "flightSpeed", label: "Flight Speed", group: "movement" },
  { id: "abilityStrength", label: "Ability Strength", group: "ability" },
  { id: "abilityDuration", label: "Ability Duration", group: "ability" },
  { id: "abilityRange", label: "Ability Range", group: "ability" },
  { id: "abilityEfficiency", label: "Ability Efficiency", group: "ability" },
];

/** The effect reader's stat name for each Archwing stat. */
const FROM_EFFECT: Partial<Record<StatId, ArchwingStatId>> = {
  health: "health",
  shields: "shield",
  armor: "armor",
  energy: "energy",
  flightSpeed: "flightSpeed",
  abilityStrength: "abilityStrength",
  abilityDuration: "abilityDuration",
  abilityRange: "abilityRange",
  abilityEfficiency: "abilityEfficiency",
};

/** Ability Efficiency stops at 175%: energy costs never drop below 25% (as for Warframes). */
const MIN_ENERGY_COST = 0.25;

/** The 8 mod slots, with the pre-installed polarities filling the first ones. */
export function archwingSlotLayout(archwing: Archwing): ArchwingSlotDefinition[] {
  return Array.from({ length: EQUIPMENT_KINDS.archwing.normalSlots }, (_, i) => ({
    slotId: `mod-${i + 1}`,
    defaultPolarity: normalizeSlotPolarity(archwing.polarities[i]),
  }));
}

/** An empty configuration for an Archwing: no mods, default polarities, a Reactor (as for Warframes). */
export function createArchwingConfiguration(archwing: Archwing): BuildConfiguration {
  return {
    orokinReactor: true,
    slots: archwingSlotLayout(archwing).map((s) => ({ slotId: s.slotId, modId: null, rank: 0 })),
    shards: [],
    arcanes: [],
  };
}

/** Why a mod can't go on this Archwing, or null when it fits. */
export function archwingSlotProblem(mod: ArchwingMod, archwing: Archwing): BuildIssue | null {
  if (mod.compatibility.kind === "unresolved") {
    return {
      code: "UNRESOLVED_TARGET",
      message: `${mod.name} targets "${mod.compatibility.sourceTarget}", which isn't matched to any Archwing yet.`,
    };
  }
  if (!archwingModFits(mod, archwing)) {
    return { code: "WRONG_ARCHWING", message: `${mod.name} doesn't fit ${archwing.name}.` };
  }
  return null;
}

/** Validates an Archwing configuration and calculates capacity, Forma and stats. */
export function calculateArchwingBuild(
  input: ArchwingEngineInput,
  catalog: ArchwingCatalog,
): ArchwingCalculationResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rulesUsed = new Set<RuleKey>([
    "archwingSlots",
    "archwingStats",
    "capacityLimit",
    "modEffectText",
  ]);

  const archwing = catalog.archwings.get(input.archwingId);
  if (!archwing) return unknownArchwingResult(input.archwingId);
  const config = input.configuration;
  const layout = archwingSlotLayout(archwing);
  const layoutById = new Map(layout.map((s) => [s.slotId, s]));
  const configById = new Map<string, BuildConfiguration["slots"][number]>();
  for (const s of config.slots) {
    if (!layoutById.has(s.slotId)) {
      errors.push({
        code: "INVALID_SLOT",
        message: `Slot "${s.slotId}" doesn't exist on ${archwing.name}.`,
        slotId: s.slotId,
      });
    } else if (configById.has(s.slotId)) {
      errors.push({
        code: "DUPLICATE_SLOT",
        message: `Slot "${s.slotId}" is configured twice.`,
        slotId: s.slotId,
      });
    } else {
      configById.set(s.slotId, s);
    }
  }
  if (config.shards.some((s) => s.shardId)) {
    errors.push({ code: "NO_SHARD_SLOTS", message: "Archwings have no Archon Shard slots." });
  }
  if (config.arcanes.some((a) => a.arcaneId)) {
    errors.push({ code: "NO_ARCANE_SLOTS", message: "Archwings can't equip arcanes." });
  }
  if (config.riven) {
    errors.push({ code: "NO_RIVEN", message: "Archwings don't take Riven mods." });
  }
  if (config.modular) {
    errors.push({ code: "NOT_MODULAR", message: `${archwing.name} isn't built from parts.` });
  }

  const families = new Map<string, ArchwingMod>();
  const slots: ArchwingSlotResult[] = [];
  const coverage: EffectCoverage[] = [];
  const bonus = Object.fromEntries(STATS.map((s) => [s.id, 0])) as Record<ArchwingStatId, number>;
  let used = 0;
  let notCounted = 0;

  for (const def of layout) {
    const cfg = configById.get(def.slotId);
    let polarity = def.defaultPolarity;
    if (cfg?.polarityOverride !== undefined) {
      const p = cfg.polarityOverride;
      if (!(SETTABLE_POLARITIES as readonly string[]).includes(p) || p === UMBRA) {
        errors.push({
          code: "INVALID_POLARITY",
          message:
            p === UMBRA
              ? "Umbra Forma only goes on Warframes, secondary and melee weapons."
              : `"${p}" isn't a polarity Forma can apply.`,
          slotId: def.slotId,
        });
      } else {
        polarity = p;
        rulesUsed.add("formaTypes");
      }
    }
    const result: ArchwingSlotResult = {
      ...def,
      polarity,
      modId: null,
      rank: 0,
      drain: 0,
      relation: null,
    };
    slots.push(result);
    if (!cfg?.modId) continue;

    const mod = catalog.archwingMods.get(cfg.modId);
    if (!mod) {
      errors.push({
        code: "UNKNOWN_MOD",
        message: `Unknown mod "${cfg.modId}".`,
        slotId: def.slotId,
      });
      continue;
    }
    result.modId = mod.id;
    result.rank = cfg.rank;
    if (cfg.rank < 0 || cfg.rank > mod.maxRank) {
      errors.push({
        code: "INVALID_RANK",
        message: `${mod.name} ranks from 0 to ${mod.maxRank}.`,
        slotId: def.slotId,
      });
      continue;
    }
    const problem = archwingSlotProblem(mod, archwing);
    if (problem) {
      errors.push({ ...problem, slotId: def.slotId });
      continue;
    }

    rulesUsed.add("noDuplicates");
    const family = modFamily(mod);
    const clash = families.get(family);
    if (clash) {
      errors.push({
        code: "DUPLICATE_MOD",
        message: `${mod.name} can't be equipped with ${clash.name}.`,
        slotId: def.slotId,
      });
      continue;
    }
    families.set(family, mod);

    const drain = modDrain(mod, cfg.rank, polarity);
    drain.rules.forEach((r) => rulesUsed.add(r));
    result.drain = drain.drain;
    result.relation = drain.relation;
    used += drain.drain;

    const from = {
      sourceKind: "mod" as const,
      sourceId: mod.id,
      sourceName: mod.name,
      slotId: def.slotId,
    };
    const { effects, unsupported } = parseEffects(mod.rankDescriptions?.[cfg.rank]);
    for (const e of effects) {
      const stat = FROM_EFFECT[e.stat];
      if (e.kind === "percent" && stat) {
        bonus[stat] += e.value;
        if (stat.startsWith("ability") || stat === "flightSpeed") {
          rulesUsed.add("archwingAbilityStats");
        }
        coverage.push({
          effectId: `${mod.id}:${stat}`,
          ...from,
          text: e.text,
          implementation: "implemented",
          verification: "verified",
        });
      } else {
        unsupported.push(e.text);
      }
    }
    for (const text of unsupported) {
      notCounted++;
      coverage.push({
        effectId: `${mod.id}:unsupported`,
        ...from,
        text,
        implementation: "not_implemented",
        verification: "unverified",
      });
    }
  }

  const base = 30 * (config.orokinReactor ? 2 : 1);
  const remaining = base - used;
  if (remaining < 0) {
    errors.push({
      code: "CAPACITY_EXCEEDED",
      message: `Mods need ${used} capacity but only ${base} is available (${-remaining} over).`,
    });
  }
  if (notCounted > 0) {
    warnings.push({
      code: "EFFECTS_NOT_CALCULATED",
      message: `${notCounted} effect${notCounted === 1 ? " isn't" : "s aren't"} counted (an augment or a conditional effect). See effect coverage.`,
    });
  }

  const baseOf: Record<ArchwingStatId, number> = {
    health: archwing.rank30Stats.health,
    shield: archwing.rank30Stats.shield,
    armor: archwing.baseStats.armor,
    energy: archwing.rank30Stats.energy,
    flightSpeed: archwing.baseStats.sprintSpeed,
    abilityStrength: 1,
    abilityDuration: 1,
    abilityRange: 1,
    abilityEfficiency: 1,
  };
  const stats = {} as ArchwingCalculationResult["stats"];
  const statLines: ArchwingStatLine[] = STATS.map(({ id, label, group }) => {
    const b = round(bonus[id]);
    const value = round(Math.max(0, baseOf[id] * (1 + b)));
    stats[id] = value;
    return {
      statId: id,
      label,
      group,
      base: baseOf[id],
      bonus: b,
      value,
      unit: group === "ability" ? "percent" : group === "movement" ? "multiplier" : "number",
    };
  });
  stats.energyCostMultiplier = round(Math.max(2 - stats.abilityEfficiency, MIN_ENERGY_COST));

  return {
    valid: errors.length === 0,
    archwingId: archwing.id,
    equipment: "archwing",
    capacity: { base, maximum: base, used, remaining },
    slots,
    forma: countForma(
      layout.map((s) => s.defaultPolarity),
      slots.map((s) => s.polarity),
    ),
    stats,
    statLines,
    errors,
    warnings,
    coverage,
    rules: [...rulesUsed].map((key) => ({
      ruleId: RULES[key].id,
      summary: RULES[key].summary,
      status: RULES[key].status,
    })),
    calculationVersion: ARCHWING_CALCULATION_VERSION,
  };
}

function unknownArchwingResult(archwingId: string): ArchwingCalculationResult {
  const stats = {
    ...(Object.fromEntries(STATS.map((s) => [s.id, 0])) as Record<ArchwingStatId, number>),
    energyCostMultiplier: 1,
  };
  return {
    valid: false,
    archwingId,
    equipment: "archwing",
    capacity: { base: 0, maximum: 0, used: 0, remaining: 0 },
    slots: [],
    forma: { forma: 0, "umbra-forma": 0, "omni-forma": 0, total: 0 },
    stats,
    statLines: [],
    errors: [{ code: "UNKNOWN_ARCHWING", message: `Unknown Archwing "${archwingId}".` }],
    warnings: [],
    coverage: [],
    rules: [],
    calculationVersion: ARCHWING_CALCULATION_VERSION,
  };
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}
