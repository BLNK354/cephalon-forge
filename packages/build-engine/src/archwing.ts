import {
  archwingModFits,
  type Archwing,
  type ArchwingMod,
  type BuildConfiguration,
  type Necramech,
  type NecramechMod,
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
import { ARCHWING_CALCULATION_VERSION, NECRAMECH_CALCULATION_VERSION } from "./version";

/*
 * Archwings and Necramechs ("vehicles") are built the same way: mod slots and a Reactor, no
 * aura, Exilus, arcanes or shards, and stats that mods multiply. Necramechs (V0.6 step 14)
 * share the Archwing data shapes; what differs is in `VEHICLES`.
 */

export type VehicleKind = "archwing" | "necramech";

export interface VehicleSpec {
  kind: VehicleKind;
  label: string;
  normalSlots: number;
  /** Capacity at the rank the engine assumes, before the Reactor doubles it. */
  baseCapacity: number;
  /** The rank the engine assumes: Archwings at 30, Necramechs at 40. */
  rank: number;
  speedLabel: string;
  rules: { slots: RuleKey; stats: RuleKey; abilities: RuleKey };
  calculationVersion: string;
}

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  archwing: {
    kind: "archwing",
    label: "Archwing",
    normalSlots: EQUIPMENT_KINDS.archwing.normalSlots,
    baseCapacity: 30,
    rank: 30,
    speedLabel: "Flight Speed",
    rules: { slots: "archwingSlots", stats: "archwingStats", abilities: "archwingAbilityStats" },
    calculationVersion: ARCHWING_CALCULATION_VERSION,
  },
  necramech: {
    kind: "necramech",
    label: "Necramech",
    normalSlots: EQUIPMENT_KINDS.necramech.normalSlots,
    baseCapacity: 40,
    rank: 40,
    speedLabel: "Sprint Speed",
    rules: {
      slots: "necramechSlots",
      stats: "necramechStats",
      abilities: "necramechAbilityStats",
    },
    calculationVersion: NECRAMECH_CALCULATION_VERSION,
  },
};

/** Archwing data the engine needs, passed in like `CompanionCatalog`. */
export interface ArchwingCatalog {
  archwings: ReadonlyMap<string, Archwing>;
  archwingMods: ReadonlyMap<string, ArchwingMod>;
}

/** Necramech data the engine needs. Necramechs share the Archwing shapes. */
export interface NecramechCatalog {
  necramechs: ReadonlyMap<string, Necramech>;
  necramechMods: ReadonlyMap<string, NecramechMod>;
}

/** Either vehicle's data, as the shared core reads it. */
export interface VehicleCatalog {
  items: ReadonlyMap<string, Archwing>;
  mods: ReadonlyMap<string, ArchwingMod>;
}

export function vehicleCatalog(kind: "archwing", catalog: ArchwingCatalog): VehicleCatalog;
export function vehicleCatalog(kind: "necramech", catalog: NecramechCatalog): VehicleCatalog;
export function vehicleCatalog(
  kind: VehicleKind,
  catalog: ArchwingCatalog | NecramechCatalog,
): VehicleCatalog {
  return kind === "archwing"
    ? {
        items: (catalog as ArchwingCatalog).archwings,
        mods: (catalog as ArchwingCatalog).archwingMods,
      }
    : {
        items: (catalog as NecramechCatalog).necramechs,
        mods: (catalog as NecramechCatalog).necramechMods,
      };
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

/** Input for a Necramech calculation, as for an Archwing. */
export interface NecramechEngineInput {
  necramechId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

/** Input for either vehicle. */
export interface VehicleEngineInput {
  itemId: string;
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
  /** Flight speed for Archwings, sprint speed for Necramechs. */
  | "speed"
  | "abilityStrength"
  | "abilityDuration"
  | "abilityRange"
  | "abilityEfficiency";

export interface ArchwingStatLine {
  statId: ArchwingStatId;
  label: string;
  group: "survival" | "ability" | "movement";
  /** At max rank; 1 (100%) for ability stats. */
  base: number;
  /** Sum of mod percent bonuses (+1 = +100%). */
  bonus: number;
  value: number;
  unit: "number" | "percent" | "multiplier";
}

export interface ArchwingCalculationResult {
  valid: boolean;
  /** The Archwing or Necramech. */
  archwingId: string;
  equipment: VehicleKind;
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

/** Necramech results have the same shape. */
export type NecramechCalculationResult = ArchwingCalculationResult;
export type VehicleCalculationResult = ArchwingCalculationResult;

const statsFor = (
  spec: VehicleSpec,
): { id: ArchwingStatId; label: string; group: ArchwingStatLine["group"] }[] => [
  { id: "health", label: "Health", group: "survival" },
  { id: "shield", label: "Shields", group: "survival" },
  { id: "armor", label: "Armor", group: "survival" },
  { id: "energy", label: "Energy", group: "survival" },
  { id: "speed", label: spec.speedLabel, group: "movement" },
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
  abilityStrength: "abilityStrength",
  abilityDuration: "abilityDuration",
  abilityRange: "abilityRange",
  abilityEfficiency: "abilityEfficiency",
};

/** The effect that changes each vehicle's speed stat. */
const SPEED_EFFECT: Record<VehicleKind, StatId> = {
  archwing: "flightSpeed",
  necramech: "sprintSpeed",
};

/** Ability Efficiency stops at 175%: energy costs never drop below 25% (as for Warframes). */
const MIN_ENERGY_COST = 0.25;

/** The mod slots (8 on an Archwing, 12 on a Necramech), pre-installed polarities first. */
export function vehicleSlotLayout(kind: VehicleKind, archwing: Archwing): ArchwingSlotDefinition[] {
  return Array.from({ length: VEHICLES[kind].normalSlots }, (_, i) => ({
    slotId: `mod-${i + 1}`,
    defaultPolarity: normalizeSlotPolarity(archwing.polarities[i]),
  }));
}

export function archwingSlotLayout(archwing: Archwing): ArchwingSlotDefinition[] {
  return vehicleSlotLayout("archwing", archwing);
}

export function necramechSlotLayout(necramech: Necramech): ArchwingSlotDefinition[] {
  return vehicleSlotLayout("necramech", necramech);
}

/** An empty configuration: no mods, default polarities, a Reactor (as for Warframes). */
export function createVehicleConfiguration(
  kind: VehicleKind,
  archwing: Archwing,
): BuildConfiguration {
  return {
    orokinReactor: true,
    slots: vehicleSlotLayout(kind, archwing).map((s) => ({
      slotId: s.slotId,
      modId: null,
      rank: 0,
    })),
    shards: [],
    arcanes: [],
  };
}

export function createArchwingConfiguration(archwing: Archwing): BuildConfiguration {
  return createVehicleConfiguration("archwing", archwing);
}

export function createNecramechConfiguration(necramech: Necramech): BuildConfiguration {
  return createVehicleConfiguration("necramech", necramech);
}

/** Why a mod can't go on this Archwing or Necramech, or null when it fits. */
export function vehicleSlotProblem(
  kind: VehicleKind,
  mod: ArchwingMod,
  archwing: Archwing,
): BuildIssue | null {
  const label = VEHICLES[kind].label;
  if (mod.compatibility.kind === "unresolved") {
    return {
      code: "UNRESOLVED_TARGET",
      message: `${mod.name} targets "${mod.compatibility.sourceTarget}", which isn't matched to any ${label} yet.`,
    };
  }
  if (!archwingModFits(mod, archwing)) {
    return {
      code: `WRONG_${label.toUpperCase()}`,
      message: `${mod.name} doesn't fit ${archwing.name}.`,
    };
  }
  return null;
}

export function archwingSlotProblem(mod: ArchwingMod, archwing: Archwing): BuildIssue | null {
  return vehicleSlotProblem("archwing", mod, archwing);
}

/** Validates an Archwing configuration and calculates capacity, Forma and stats. */
export function calculateArchwingBuild(
  input: ArchwingEngineInput,
  catalog: ArchwingCatalog,
): ArchwingCalculationResult {
  return calculateVehicleBuild(
    "archwing",
    { ...input, itemId: input.archwingId },
    vehicleCatalog("archwing", catalog),
  );
}

/** Validates a Necramech configuration and calculates capacity, Forma and stats. */
export function calculateNecramechBuild(
  input: NecramechEngineInput,
  catalog: NecramechCatalog,
): NecramechCalculationResult {
  return calculateVehicleBuild(
    "necramech",
    { ...input, itemId: input.necramechId },
    vehicleCatalog("necramech", catalog),
  );
}

/** Validates an Archwing or Necramech configuration and calculates capacity, Forma and stats. */
export function calculateVehicleBuild(
  kind: VehicleKind,
  input: VehicleEngineInput,
  catalog: VehicleCatalog,
): VehicleCalculationResult {
  const spec = VEHICLES[kind];
  const STATS = statsFor(spec);
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rulesUsed = new Set<RuleKey>([
    spec.rules.slots,
    spec.rules.stats,
    "capacityLimit",
    "modEffectText",
  ]);

  const archwing = catalog.items.get(input.itemId);
  if (!archwing) return unknownVehicleResult(spec, input.itemId);
  const config = input.configuration;
  const layout = vehicleSlotLayout(kind, archwing);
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
    errors.push({ code: "NO_SHARD_SLOTS", message: `${spec.label}s have no Archon Shard slots.` });
  }
  if (config.arcanes.some((a) => a.arcaneId)) {
    errors.push({ code: "NO_ARCANE_SLOTS", message: `${spec.label}s can't equip arcanes.` });
  }
  if (config.riven) {
    errors.push({ code: "NO_RIVEN", message: `${spec.label}s don't take Riven mods.` });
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

    const mod = catalog.mods.get(cfg.modId);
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
    const problem = vehicleSlotProblem(kind, mod, archwing);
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
      const stat = e.stat === SPEED_EFFECT[kind] ? "speed" : FROM_EFFECT[e.stat];
      if (e.kind === "percent" && stat) {
        bonus[stat] += e.value;
        if (stat.startsWith("ability") || stat === "speed") {
          rulesUsed.add(spec.rules.abilities);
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

  const base = spec.baseCapacity * (config.orokinReactor ? 2 : 1);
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
    speed: archwing.baseStats.sprintSpeed,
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
    equipment: kind,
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
    calculationVersion: spec.calculationVersion,
  };
}

function unknownVehicleResult(spec: VehicleSpec, archwingId: string): VehicleCalculationResult {
  const stats = {
    ...(Object.fromEntries(statsFor(spec).map((s) => [s.id, 0])) as Record<ArchwingStatId, number>),
    energyCostMultiplier: 1,
  };
  return {
    valid: false,
    archwingId,
    equipment: spec.kind,
    capacity: { base: 0, maximum: 0, used: 0, remaining: 0 },
    slots: [],
    forma: { forma: 0, "umbra-forma": 0, "omni-forma": 0, total: 0 },
    stats,
    statLines: [],
    errors: [
      {
        code: `UNKNOWN_${spec.label.toUpperCase()}`,
        message: `Unknown ${spec.label} "${archwingId}".`,
      },
    ],
    warnings: [],
    coverage: [],
    rules: [],
    calculationVersion: spec.calculationVersion,
  };
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}
