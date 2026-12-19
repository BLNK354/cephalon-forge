import {
  COMPANION_EXCLUSIVE_GROUP_LIMITS,
  COMPANION_PART_KINDS,
  companionModFits,
  MODULAR_COMPANION_PARTS,
  type BuildConfiguration,
  type Companion,
  type CompanionMod,
  type CompanionPart,
  type CompanionPartKind,
} from "@cephalon-forge/shared";
import { parseEffects } from "./effects";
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
import { COMPANION_CALCULATION_VERSION } from "./version";

/** Companion data the engine needs, passed in like `WeaponCatalog`. */
export interface CompanionCatalog {
  companions: ReadonlyMap<string, Companion>;
  companionMods: ReadonlyMap<string, CompanionMod>;
  /** MOA and Hound parts. */
  companionParts: ReadonlyMap<string, CompanionPart>;
}

/** A MOA's or Hound's chosen parts and gilding, as saved in the configuration. */
export type ModularConfiguration = NonNullable<BuildConfiguration["modular"]>;

/**
 * Input for a companion calculation. The configuration is the same shape as a Warframe's:
 * `orokinReactor` is the companion's Reactor; `shards`, `arcanes` and `riven` must stay empty.
 */
export interface CompanionEngineInput {
  companionId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

export interface CompanionSlotDefinition {
  slotId: string;
  /** Precepts are used in slot order: mod-1 (top left) first. */
  priority: number;
  defaultPolarity: string | null;
}

export interface CompanionSlotResult extends CompanionSlotDefinition {
  polarity: string | null;
  modId: string | null;
  rank: number;
  drain: number;
  relation: SlotRelation | null;
}

export type CompanionStatId = "health" | "shield" | "armor";

export interface CompanionStatLine {
  statId: CompanionStatId;
  label: string;
  /** At rank 30 (a Hound's from its Core). */
  base: number;
  /** A MOA's or Hound's parts, doubled when gilded (+0.15 = +15%). 0 for others. */
  partBonus: number;
  /** Sum of mod percent bonuses (+2.5 = +250%). */
  bonus: number;
  value: number;
}

export interface CompanionPrecept {
  slotId: string;
  /** 1 is used most often. */
  priority: number;
  modId: string;
  name: string;
}

export interface CompanionCalculationResult {
  valid: boolean;
  companionId: string;
  equipment: "companion";
  capacity: { base: number; maximum: number; used: number; remaining: number };
  slots: CompanionSlotResult[];
  forma: FormaCount;
  stats: Record<CompanionStatId, number>;
  statLines: CompanionStatLine[];
  /** Precepts in the order the companion prefers them. */
  precepts: CompanionPrecept[];
  errors: BuildIssue[];
  warnings: BuildIssue[];
  coverage: EffectCoverage[];
  rules: RuleUsage[];
  calculationVersion: string;
}

/** Sentinels' rank 0 stats grow to 3.5× at rank 30 (Sentinel page, "Max Stats"). */
export const SENTINEL_RANK_30_MULTIPLIER = 3.5;

const STAT_LABELS: Record<CompanionStatId, string> = {
  health: "Health",
  shield: "Shields",
  armor: "Armor",
};

/**
 * The 10 mod slots, with the pre-installed polarities filling the first ones. A MOA's
 * Bracket or a Hound's Stabilizer adds one after its four Penjaga slots (pass the chosen
 * parts).
 */
export function companionSlotLayout(
  companion: Companion,
  parts: readonly CompanionPart[] = [],
): CompanionSlotDefinition[] {
  const extra = parts.find((p) => p.polarity && p.modular === companion.modular)?.polarity;
  const polarities = extra ? [...companion.polarities, extra] : companion.polarities;
  return Array.from({ length: EQUIPMENT_KINDS.companion.normalSlots }, (_, i) => ({
    slotId: `mod-${i + 1}`,
    priority: i + 1,
    defaultPolarity: normalizeSlotPolarity(polarities[i]),
  }));
}

/** The first part of each kind a MOA or Hound needs, gilded. Undefined for other companions. */
export function defaultModularConfiguration(
  companion: Companion,
  parts: Iterable<CompanionPart>,
): ModularConfiguration | undefined {
  if (!companion.modular) return undefined;
  const list = [...parts];
  const config: ModularConfiguration = { gilded: true };
  for (const kind of MODULAR_COMPANION_PARTS[companion.modular]) {
    const first = list.find((p) => p.modular === companion.modular && p.part === kind);
    if (first) config[kind] = first.id;
  }
  return config;
}

/** The chosen parts that exist, in part order (Core first). */
export function chosenCompanionParts(
  modular: ModularConfiguration | undefined,
  parts: ReadonlyMap<string, CompanionPart>,
): CompanionPart[] {
  if (!modular) return [];
  return COMPANION_PART_KINDS.flatMap((kind) => {
    const part = modular[kind] ? parts.get(modular[kind]) : undefined;
    return part ? [part] : [];
  });
}

/**
 * An empty configuration for a companion: no mods, default polarities, no Reactor. MOAs
 * and Hounds start gilded, with the first part of each kind (pass the catalog's parts).
 */
export function createCompanionConfiguration(
  companion: Companion,
  parts: Iterable<CompanionPart> = [],
): BuildConfiguration {
  const modular = defaultModularConfiguration(companion, parts);
  const chosen = modular
    ? chosenCompanionParts(modular, new Map([...parts].map((p) => [p.id, p])))
    : [];
  return {
    orokinReactor: false,
    slots: companionSlotLayout(companion, chosen).map((s) => ({
      slotId: s.slotId,
      modId: null,
      rank: 0,
    })),
    shards: [],
    arcanes: [],
    ...(modular ? { modular } : {}),
  };
}

const PART_LABELS: Record<CompanionPartKind, string> = {
  core: "Core",
  gyro: "Gyro",
  bracket: "Bracket",
  stabilizer: "Stabilizer",
};

/** Checks a MOA's or Hound's parts; returns the ones that can be used. */
function checkModularParts(
  companion: Companion,
  modular: ModularConfiguration | undefined,
  catalog: CompanionCatalog,
  errors: BuildIssue[],
): CompanionPart[] {
  if (!companion.modular) {
    if (modular) {
      errors.push({
        code: "NOT_MODULAR",
        message: `${companion.name} isn't built from parts.`,
      });
    }
    return [];
  }
  const needed: readonly CompanionPartKind[] = MODULAR_COMPANION_PARTS[companion.modular];
  const chosen: CompanionPart[] = [];
  for (const kind of COMPANION_PART_KINDS) {
    const id = modular?.[kind];
    if (!needed.includes(kind)) {
      if (id) {
        errors.push({
          code: "WRONG_PART",
          message: `A ${companion.type} has no ${PART_LABELS[kind]}.`,
        });
      }
      continue;
    }
    if (!id) {
      errors.push({
        code: "MISSING_PART",
        message: `Choose ${companion.name}'s ${PART_LABELS[kind]}.`,
      });
      continue;
    }
    const part = catalog.companionParts.get(id);
    if (!part) {
      errors.push({ code: "UNKNOWN_PART", message: `Unknown part "${id}".` });
    } else if (part.modular !== companion.modular || part.part !== kind) {
      errors.push({
        code: "WRONG_PART",
        message: `${part.name} isn't a ${companion.type} ${PART_LABELS[kind]}.`,
      });
    } else {
      chosen.push(part);
    }
  }
  return chosen;
}

/** Why a mod can't go on this companion, or null when it fits. */
export function companionSlotProblem(mod: CompanionMod, companion: Companion): BuildIssue | null {
  if (mod.sourceVariant === "pvp") {
    return { code: "CONCLAVE_ONLY", message: `${mod.name} is a Conclave (PvP) mod.` };
  }
  if (mod.compatibility.kind === "unresolved") {
    return {
      code: "UNRESOLVED_TARGET",
      message: `${mod.name} targets "${mod.compatibility.sourceTarget}", which isn't matched to any companion yet.`,
    };
  }
  if (!companionModFits(mod, companion)) {
    return { code: "WRONG_COMPANION", message: `${mod.name} doesn't fit ${companion.name}.` };
  }
  return null;
}

/**
 * A companion's health, shield and armour at rank 30, before mods and part bonuses. A
 * Hound's come from its Core (pass the chosen parts).
 */
export function companionRank30Stats(
  companion: Companion,
  parts: readonly CompanionPart[] = [],
): Record<CompanionStatId, number> {
  const core = parts.find((p) => p.baseStats && p.modular === companion.modular)?.baseStats;
  const base = core ?? companion.stats;
  const m = companion.statsGrowWithRank ? SENTINEL_RANK_30_MULTIPLIER : 1;
  return {
    health: round(base.health * m),
    shield: round(base.shield * m),
    armor: round(base.armor * m),
  };
}

const GROUP_LIMIT_TEXT: Record<string, string> = {
  "moa-precept": "a MOA can equip only 2 of the MOA precepts",
  "hound-audit": "a Hound can equip only one Audit precept",
  "hound-denial": "a Hound can equip only one Denial precept",
  "hound-prospectus": "a Hound can equip only one Prospectus precept",
};

/** "+125% of Warframe's Max Health": depends on the Warframe, so it isn't counted here. */
const LINK_LINE = /of Warframe's/i;

/** Validates a companion configuration and calculates capacity, Forma, stats and precepts. */
export function calculateCompanionBuild(
  input: CompanionEngineInput,
  catalog: CompanionCatalog,
): CompanionCalculationResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rulesUsed = new Set<RuleKey>([
    "companionSlots",
    "companionStats",
    "capacityLimit",
    "modEffectText",
  ]);

  const companion = catalog.companions.get(input.companionId);
  if (!companion) return unknownCompanionResult(input.companionId);
  const config = input.configuration;
  const parts = checkModularParts(companion, config.modular, catalog, errors);
  if (companion.modular) rulesUsed.add("modularParts");
  // Gilding doubles the parts' bonuses and allows Forma. Only MOAs and Hounds are built ungilded.
  const gilded = !companion.modular || config.modular?.gilded !== false;
  const layout = companionSlotLayout(companion, parts);
  const layoutById = new Map(layout.map((s) => [s.slotId, s]));
  const configById = new Map<string, BuildConfiguration["slots"][number]>();
  for (const s of config.slots) {
    if (!layoutById.has(s.slotId)) {
      errors.push({
        code: "INVALID_SLOT",
        message: `Slot "${s.slotId}" doesn't exist on ${companion.name}.`,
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
    errors.push({ code: "NO_SHARD_SLOTS", message: "Companions have no Archon Shard slots." });
  }
  if (config.arcanes.some((a) => a.arcaneId)) {
    errors.push({ code: "NO_ARCANE_SLOTS", message: "Companions can't equip arcanes." });
  }
  if (config.riven) {
    errors.push({ code: "NO_RIVEN", message: "Companions don't take Riven mods." });
  }

  const families = new Map<string, CompanionMod>();
  const groupCounts = new Map<string, number>();
  const slots: CompanionSlotResult[] = [];
  const precepts: CompanionPrecept[] = [];
  const coverage: EffectCoverage[] = [];
  const bonus: Record<CompanionStatId, number> = { health: 0, shield: 0, armor: 0 };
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
      } else if (!gilded) {
        errors.push({
          code: "NOT_GILDED",
          message: `Gild ${companion.name} before adding Forma.`,
          slotId: def.slotId,
        });
        rulesUsed.add("gilding");
      } else {
        polarity = p;
        rulesUsed.add("formaTypes");
      }
    }
    const result: CompanionSlotResult = {
      ...def,
      polarity,
      modId: null,
      rank: 0,
      drain: 0,
      relation: null,
    };
    slots.push(result);
    if (!cfg?.modId) continue;

    const mod = catalog.companionMods.get(cfg.modId);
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
    const problem = companionSlotProblem(mod, companion);
    if (problem) {
      errors.push({ ...problem, slotId: def.slotId });
      continue;
    }

    rulesUsed.add("noDuplicates");
    const family = modFamily(mod);
    const sameFamily = families.get(family);
    const clash =
      sameFamily ??
      [...families.values()].find(
        (other) =>
          other.incompatibleModIds.includes(mod.id) || mod.incompatibleModIds.includes(other.id),
      );
    if (clash) {
      if (!sameFamily) rulesUsed.add("companionIncompatibleMods");
      errors.push({
        code: "DUPLICATE_MOD",
        message: `${mod.name} can't be equipped with ${clash.name}.`,
        slotId: def.slotId,
      });
      continue;
    }
    families.set(family, mod);

    if (mod.exclusiveGroup) {
      rulesUsed.add("modularPreceptLimits");
      const count = (groupCounts.get(mod.exclusiveGroup) ?? 0) + 1;
      groupCounts.set(mod.exclusiveGroup, count);
      const limit = COMPANION_EXCLUSIVE_GROUP_LIMITS[mod.exclusiveGroup] ?? 1;
      if (count > limit) {
        errors.push({
          code: "PRECEPT_LIMIT",
          message: `${mod.name}: ${GROUP_LIMIT_TEXT[mod.exclusiveGroup] ?? `only ${limit} of these fit`}.`,
          slotId: def.slotId,
        });
        continue;
      }
    }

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
    if (mod.isPrecept) {
      rulesUsed.add("preceptPriority");
      precepts.push({ slotId: def.slotId, priority: def.priority, modId: mod.id, name: mod.name });
      coverage.push({
        effectId: `${mod.id}:precept`,
        ...from,
        implementation: "not_implemented",
        verification: "unverified",
        reason: "A precept is something the companion does; it has no stat to count.",
      });
      continue;
    }
    const { effects, unsupported } = parseEffects(mod.rankDescriptions?.[cfg.rank]);
    for (const e of effects) {
      const stat = e.stat === "shields" ? "shield" : e.stat;
      if (e.kind === "percent" && (stat === "health" || stat === "shield" || stat === "armor")) {
        bonus[stat] += e.value;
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
      const link = LINK_LINE.test(text);
      if (link) rulesUsed.add("linkMods");
      coverage.push({
        effectId: `${mod.id}:unsupported`,
        ...from,
        text,
        implementation: "not_implemented",
        verification: "unverified",
        ...(link ? { reason: "Depends on your Warframe's stats, so it isn't counted here." } : {}),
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
      message: `${notCounted} effect${notCounted === 1 ? " isn't" : "s aren't"} counted (conditional, or it depends on your Warframe). See effect coverage.`,
    });
  }

  if (parts.length) {
    rulesUsed.add("gilding");
  }
  const rank30 = companionRank30Stats(companion, parts);
  const partMultiplier = gilded ? 2 : 1;
  const stats = {} as Record<CompanionStatId, number>;
  const statLines: CompanionStatLine[] = (["health", "shield", "armor"] as const).map((id) => {
    const b = round(bonus[id]);
    // Part bonuses add to mod bonuses (Hound page: "additive with mods like Calculated
    // Redirection").
    const partBonus = round(parts.reduce((sum, p) => sum + p.statBonus[id], 0) * partMultiplier);
    const value = round(rank30[id] * (1 + partBonus + b));
    stats[id] = value;
    return { statId: id, label: STAT_LABELS[id], base: rank30[id], partBonus, bonus: b, value };
  });

  return {
    valid: errors.length === 0,
    companionId: companion.id,
    equipment: "companion",
    capacity: { base, maximum: base, used, remaining },
    slots,
    forma: countForma(
      layout.map((s) => s.defaultPolarity),
      slots.map((s) => s.polarity),
    ),
    stats,
    statLines,
    precepts,
    errors,
    warnings,
    coverage,
    rules: [...rulesUsed].map((key) => ({
      ruleId: RULES[key].id,
      summary: RULES[key].summary,
      status: RULES[key].status,
    })),
    calculationVersion: COMPANION_CALCULATION_VERSION,
  };
}

function unknownCompanionResult(companionId: string): CompanionCalculationResult {
  return {
    valid: false,
    companionId,
    equipment: "companion",
    capacity: { base: 0, maximum: 0, used: 0, remaining: 0 },
    slots: [],
    forma: { forma: 0, "umbra-forma": 0, "omni-forma": 0, total: 0 },
    stats: { health: 0, shield: 0, armor: 0 },
    statLines: [],
    precepts: [],
    errors: [{ code: "UNKNOWN_COMPANION", message: `Unknown companion "${companionId}".` }],
    warnings: [],
    coverage: [],
    rules: [],
    calculationVersion: COMPANION_CALCULATION_VERSION,
  };
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}
