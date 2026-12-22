import {
  archwingModFits,
  type Archwing,
  type ArchwingMod,
  type BuildConfiguration,
  type KDrive,
  type KDriveMod,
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
import {
  ARCHWING_CALCULATION_VERSION,
  KDRIVE_CALCULATION_VERSION,
  NECRAMECH_CALCULATION_VERSION,
} from "./version";

/*
 * Archwings, Necramechs and K-Drives ("vehicles") are built the same way: mod slots and a
 * Reactor, no aura, Exilus, arcanes or shards, and stats that mods multiply. Necramechs (V0.6
 * step 14) share the Archwing data shapes; K-Drives (step 16) have their own, with movement
 * stats only. What differs is in `VEHICLES`.
 */

export type VehicleKind = "archwing" | "necramech" | "k-drive";

/** Vehicles with goal scores and a build maker. K-Drive builds are about tricks and feel. */
export type ScoredVehicleKind = Exclude<VehicleKind, "k-drive">;

/** What the core reads from any vehicle. */
export type VehicleItem = Archwing | KDrive;

export interface VehicleSpec {
  kind: VehicleKind;
  label: string;
  normalSlots: number;
  /** Capacity at the rank the engine assumes, before the Reactor doubles it. */
  baseCapacity: number;
  /** The rank the engine assumes: Archwings and K-Drives at 30, Necramechs at 40. */
  rank: number;
  rules: { slots: RuleKey; stats: RuleKey; abilities: RuleKey | null };
  calculationVersion: string;
  /** The stats the builder shows, in order. */
  stats: { id: ArchwingStatId; label: string; group: ArchwingStatLine["group"] }[];
  /** Each stat's value before mods. */
  baseOf: (item: VehicleItem) => Partial<Record<ArchwingStatId, number>>;
  /** Which mod effect changes which stat. */
  effects: Partial<Record<StatId, ArchwingStatId>>;
}

/** The effect reader's stat name for each Archwing and Necramech stat. */
const SURVIVAL_EFFECTS: Partial<Record<StatId, ArchwingStatId>> = {
  health: "health",
  shields: "shield",
  armor: "armor",
  energy: "energy",
  abilityStrength: "abilityStrength",
  abilityDuration: "abilityDuration",
  abilityRange: "abilityRange",
  abilityEfficiency: "abilityEfficiency",
};

const archwingStats = (speedLabel: string): VehicleSpec["stats"] => [
  { id: "health", label: "Health", group: "survival" },
  { id: "shield", label: "Shields", group: "survival" },
  { id: "armor", label: "Armor", group: "survival" },
  { id: "energy", label: "Energy", group: "survival" },
  { id: "speed", label: speedLabel, group: "movement" },
  { id: "abilityStrength", label: "Ability Strength", group: "ability" },
  { id: "abilityDuration", label: "Ability Duration", group: "ability" },
  { id: "abilityRange", label: "Ability Range", group: "ability" },
  { id: "abilityEfficiency", label: "Ability Efficiency", group: "ability" },
];

/** Max rank survival stats; ability stats start at 100%. */
function archwingBase(item: VehicleItem): Partial<Record<ArchwingStatId, number>> {
  if (!("rank30Stats" in item)) return {};
  return {
    health: item.rank30Stats.health,
    shield: item.rank30Stats.shield,
    armor: item.baseStats.armor,
    energy: item.rank30Stats.energy,
    speed: item.baseStats.sprintSpeed,
    abilityStrength: 1,
    abilityDuration: 1,
    abilityRange: 1,
    abilityEfficiency: 1,
  };
}

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  archwing: {
    kind: "archwing",
    label: "Archwing",
    normalSlots: EQUIPMENT_KINDS.archwing.normalSlots,
    baseCapacity: 30,
    rank: 30,
    rules: { slots: "archwingSlots", stats: "archwingStats", abilities: "archwingAbilityStats" },
    calculationVersion: ARCHWING_CALCULATION_VERSION,
    stats: archwingStats("Flight Speed"),
    baseOf: archwingBase,
    effects: { ...SURVIVAL_EFFECTS, flightSpeed: "speed" },
  },
  necramech: {
    kind: "necramech",
    label: "Necramech",
    normalSlots: EQUIPMENT_KINDS.necramech.normalSlots,
    baseCapacity: 40,
    rank: 40,
    rules: {
      slots: "necramechSlots",
      stats: "necramechStats",
      abilities: "necramechAbilityStats",
    },
    calculationVersion: NECRAMECH_CALCULATION_VERSION,
    stats: archwingStats("Sprint Speed"),
    baseOf: archwingBase,
    effects: { ...SURVIVAL_EFFECTS, sprintSpeed: "speed" },
  },
  "k-drive": {
    kind: "k-drive",
    label: "K-Drive",
    normalSlots: EQUIPMENT_KINDS["k-drive"].normalSlots,
    baseCapacity: 30,
    rank: 30,
    rules: { slots: "kdriveSlots", stats: "kdriveStats", abilities: null },
    calculationVersion: KDRIVE_CALCULATION_VERSION,
    stats: [
      { id: "speed", label: "Speed", group: "movement" },
      { id: "boostSpeed", label: "Boost Speed", group: "movement" },
      { id: "jumpHeight", label: "Jump Height", group: "movement" },
      { id: "jumpChargeTime", label: "Jump Charge Time", group: "movement" },
    ],
    baseOf: (item) =>
      "boostSpeed" in item.baseStats
        ? {
            speed: item.baseStats.speed,
            boostSpeed: item.baseStats.boostSpeed,
            jumpHeight: item.baseStats.jumpHeight,
            jumpChargeTime: item.baseStats.jumpChargeTime,
          }
        : {},
    effects: {
      kdriveSpeed: "speed",
      kdriveBoostSpeed: "boostSpeed",
      kdriveJumpHeight: "jumpHeight",
      jumpChargeTime: "jumpChargeTime",
    },
  },
};

/** Units the builder shows each stat in. */
export const VEHICLE_STAT_UNITS: Partial<Record<ArchwingStatId, ArchwingStatLine["unit"]>> = {
  abilityStrength: "percent",
  abilityDuration: "percent",
  abilityRange: "percent",
  abilityEfficiency: "percent",
  jumpChargeTime: "seconds",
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

/** K-Drive data the engine needs. */
export interface KDriveCatalog {
  kdrives: ReadonlyMap<string, KDrive>;
  kdriveMods: ReadonlyMap<string, KDriveMod>;
}

/** Any vehicle's data, as the shared core reads it. */
export interface VehicleCatalog<T extends VehicleItem = VehicleItem> {
  items: ReadonlyMap<string, T>;
  mods: ReadonlyMap<string, ArchwingMod>;
}

export function vehicleCatalog(
  kind: "archwing",
  catalog: ArchwingCatalog,
): VehicleCatalog<Archwing>;
export function vehicleCatalog(
  kind: "necramech",
  catalog: NecramechCatalog,
): VehicleCatalog<Necramech>;
export function vehicleCatalog(kind: "k-drive", catalog: KDriveCatalog): VehicleCatalog<KDrive>;
export function vehicleCatalog(
  kind: VehicleKind,
  catalog: ArchwingCatalog | NecramechCatalog | KDriveCatalog,
): VehicleCatalog {
  if (kind === "archwing") {
    const c = catalog as ArchwingCatalog;
    return { items: c.archwings, mods: c.archwingMods };
  }
  if (kind === "necramech") {
    const c = catalog as NecramechCatalog;
    return { items: c.necramechs, mods: c.necramechMods };
  }
  const c = catalog as KDriveCatalog;
  return { items: c.kdrives, mods: c.kdriveMods };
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

/** Input for a K-Drive calculation, as for an Archwing. */
export interface KDriveEngineInput {
  kdriveId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

/** Input for any vehicle. */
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
  /** Flight speed for Archwings, sprint speed for Necramechs, speed for K-Drives. */
  | "speed"
  | "abilityStrength"
  | "abilityDuration"
  | "abilityRange"
  | "abilityEfficiency"
  /** K-Drives only. */
  | "boostSpeed"
  | "jumpHeight"
  /** K-Drives only; seconds, so lower is better. */
  | "jumpChargeTime";

const ALL_STAT_IDS: ArchwingStatId[] = [
  "health",
  "shield",
  "armor",
  "energy",
  "speed",
  "abilityStrength",
  "abilityDuration",
  "abilityRange",
  "abilityEfficiency",
  "boostSpeed",
  "jumpHeight",
  "jumpChargeTime",
];

export interface ArchwingStatLine {
  statId: ArchwingStatId;
  label: string;
  group: "survival" | "ability" | "movement";
  /** At max rank; 1 (100%) for ability stats. */
  base: number;
  /** Sum of mod percent bonuses (+1 = +100%). */
  bonus: number;
  value: number;
  unit: "number" | "percent" | "multiplier" | "seconds";
}

export interface ArchwingCalculationResult {
  valid: boolean;
  /** The Archwing, Necramech or K-Drive. */
  archwingId: string;
  equipment: VehicleKind;
  capacity: { base: number; maximum: number; used: number; remaining: number };
  slots: ArchwingSlotResult[];
  forma: FormaCount;
  /** Every stat id; ones the vehicle doesn't have are 0. */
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

/** Ability Efficiency stops at 175%: energy costs never drop below 25% (as for Warframes). */
const MIN_ENERGY_COST = 0.25;

/** The mod slots (8 on an Archwing or K-Drive, 12 on a Necramech), pre-installed polarities first. */
export function vehicleSlotLayout(
  kind: VehicleKind,
  archwing: VehicleItem,
): ArchwingSlotDefinition[] {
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
  archwing: VehicleItem,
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

export function createKDriveConfiguration(kdrive: KDrive): BuildConfiguration {
  return createVehicleConfiguration("k-drive", kdrive);
}

/** Why a mod can't go on this Archwing, Necramech or K-Drive, or null when it fits. */
export function vehicleSlotProblem(
  kind: VehicleKind,
  mod: ArchwingMod,
  archwing: VehicleItem,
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
      code: `WRONG_${label.toUpperCase().replace("-", "")}`,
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

/** Validates a K-Drive configuration and calculates capacity, Forma and stats. */
export function calculateKDriveBuild(
  input: KDriveEngineInput,
  catalog: KDriveCatalog,
): VehicleCalculationResult {
  return calculateVehicleBuild(
    "k-drive",
    { ...input, itemId: input.kdriveId },
    vehicleCatalog("k-drive", catalog),
  );
}

/** Validates any vehicle's configuration and calculates capacity, Forma and stats. */
export function calculateVehicleBuild(
  kind: VehicleKind,
  input: VehicleEngineInput,
  catalog: VehicleCatalog,
): VehicleCalculationResult {
  const spec = VEHICLES[kind];
  const STATS = spec.stats;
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
  const bonus = Object.fromEntries(ALL_STAT_IDS.map((id) => [id, 0])) as Record<
    ArchwingStatId,
    number
  >;
  const shown = new Set(STATS.map((s) => s.id));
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
      const stat = spec.effects[e.stat];
      if (e.kind === "percent" && stat && shown.has(stat)) {
        bonus[stat] += e.value;
        if (spec.rules.abilities && (stat.startsWith("ability") || stat === "speed")) {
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

  const baseOf = spec.baseOf(archwing);
  const stats = {
    ...(Object.fromEntries(ALL_STAT_IDS.map((id) => [id, 0])) as Record<ArchwingStatId, number>),
    energyCostMultiplier: 1,
  };
  const statLines: ArchwingStatLine[] = STATS.map(({ id, label, group }) => {
    const b = round(bonus[id]);
    const base = baseOf[id] ?? 0;
    const value = round(Math.max(0, base * (1 + b)));
    stats[id] = value;
    return {
      statId: id,
      label,
      group,
      base,
      bonus: b,
      value,
      unit: VEHICLE_STAT_UNITS[id] ?? (group === "movement" ? "multiplier" : "number"),
    };
  });
  if (spec.rules.abilities) {
    stats.energyCostMultiplier = round(Math.max(2 - stats.abilityEfficiency, MIN_ENERGY_COST));
  }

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
    ...(Object.fromEntries(ALL_STAT_IDS.map((id) => [id, 0])) as Record<ArchwingStatId, number>),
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
        code: `UNKNOWN_${spec.label.toUpperCase().replace("-", "")}`,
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
