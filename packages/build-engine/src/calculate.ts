import { slotCompatibility } from "./compatibility";
import { rankEffects } from "./effects";
import { resolveExtras } from "./extras";
import { modFamily } from "./families";
import { countForma } from "./forma";
import { auraBonus, modDrain, SETTABLE_POLARITIES, UMBRA, type DrainResult } from "./polarity";
import { EXILUS_UNCONFIRMED, RULES, type RuleKey } from "./rules/registry";
import { slotLayout } from "./slots";
import { calculateStats, type EffectSource } from "./stats";
import type {
  BuildCalculationResult,
  BuildEngineInput,
  BuildIssue,
  EngineCatalog,
  SlotResult,
} from "./types";
import { CALCULATION_VERSION } from "./version";

const BASE_CAPACITY_RANK_30 = 30;

/**
 * Validates a configuration and calculates capacity, Forma and supported stats.
 * Pure and deterministic: same input and catalog, same result.
 */
export function calculateBuild(
  input: BuildEngineInput,
  catalog: EngineCatalog,
): BuildCalculationResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rulesUsed = new Set<RuleKey>(["slotLayout", "baseCapacity", "capacityLimit"]);

  const warframe = catalog.warframes.get(input.warframeId);
  if (!warframe) {
    return emptyResult([
      { code: "UNKNOWN_WARFRAME", message: `Unknown Warframe "${input.warframeId}".` },
    ]);
  }

  const layout = slotLayout(warframe);
  const layoutById = new Map(layout.map((s) => [s.slotId, s]));
  const configById = new Map<string, BuildEngineInput["configuration"]["slots"][number]>();

  for (const s of input.configuration.slots) {
    if (!layoutById.has(s.slotId)) {
      errors.push({
        code: "INVALID_SLOT",
        message: `Slot "${s.slotId}" doesn't exist on ${warframe.name}.`,
        slotId: s.slotId,
      });
      continue;
    }
    if (configById.has(s.slotId)) {
      errors.push({
        code: "DUPLICATE_SLOT",
        message: `Slot "${s.slotId}" is configured twice.`,
        slotId: s.slotId,
      });
      continue;
    }
    configById.set(s.slotId, s);
  }

  const families = new Map<string, string>();
  const equipped: EffectSource[] = [];
  const slots: SlotResult[] = [];
  let used = 0;
  let aura = 0;

  for (const def of layout) {
    const cfg = configById.get(def.slotId);
    let polarity = def.defaultPolarity;

    if (cfg?.polarityOverride !== undefined) {
      const p = cfg.polarityOverride;
      if (!(SETTABLE_POLARITIES as readonly string[]).includes(p)) {
        errors.push({
          code: "INVALID_POLARITY",
          message: `"${p}" isn't a polarity Forma can apply.`,
          slotId: def.slotId,
        });
      } else if (p === UMBRA && def.kind !== "normal") {
        errors.push({
          code: "INVALID_POLARITY",
          message: "Umbra Forma can't be applied to aura or Exilus slots.",
          slotId: def.slotId,
        });
      } else {
        polarity = p;
        rulesUsed.add("formaTypes");
      }
    }

    const result: SlotResult = {
      slotId: def.slotId,
      kind: def.kind,
      polarity,
      defaultPolarity: def.defaultPolarity,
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

    const problem = slotCompatibility(mod, def.kind, warframe);
    if (problem) {
      errors.push({ ...problem, slotId: def.slotId });
      continue;
    }
    if (def.kind === "exilus") {
      rulesUsed.add("exilusEligibility");
      if (EXILUS_UNCONFIRMED.has(mod.name)) {
        warnings.push({
          code: "EXILUS_UNCONFIRMED",
          message: `${mod.name} is flagged Exilus-compatible by the data source but isn't on the wiki's Exilus list.`,
          slotId: def.slotId,
        });
      }
    }

    const family = modFamily(mod);
    const clash = families.get(family);
    rulesUsed.add("noDuplicates");
    if (clash) {
      errors.push({
        code: "DUPLICATE_MOD",
        message: `${mod.name} can't be equipped with ${clash} (same mod or variant).`,
        slotId: def.slotId,
      });
      continue;
    }
    families.set(family, mod.name);
    equipped.push({
      kind: "mod",
      id: mod.id,
      name: mod.name,
      slotId: def.slotId,
      ...rankEffects(mod, cfg.rank),
    });

    const drain: DrainResult =
      def.kind === "aura" ? auraBonus(mod, cfg.rank, polarity) : modDrain(mod, cfg.rank, polarity);
    drain.rules.forEach((r) => rulesUsed.add(r));
    result.drain = drain.drain;
    result.relation = drain.relation;
    if (drain.drain < 0) aura += -drain.drain;
    else used += drain.drain;

    for (const r of drain.rules) {
      if (RULES[r].status === "unverified") {
        warnings.push({
          code: "UNVERIFIED_RULE",
          message: `${mod.name}: ${RULES[r].summary} (not confirmed by a source).`,
          slotId: def.slotId,
        });
      }
    }
  }

  const base = BASE_CAPACITY_RANK_30 * (input.configuration.orokinReactor ? 2 : 1);
  const maximum = base + aura;
  const remaining = maximum - used;
  if (remaining < 0) {
    errors.push({
      code: "CAPACITY_EXCEEDED",
      message: `Mods need ${used} capacity but only ${maximum} is available (${-remaining} over).`,
    });
  }

  const forma = countForma(
    layout.map((s) => s.defaultPolarity),
    slots.map((s) => s.polarity),
  );

  const extras = resolveExtras(input.configuration, warframe, catalog);
  errors.push(...extras.errors);
  warnings.push(...extras.warnings);
  extras.rules.forEach((r) => rulesUsed.add(r));

  // Stats only use items that passed validation; invalid ones are already errors.
  const statsResult = calculateStats(warframe, [...equipped, ...extras.sources]);
  statsResult.rules.forEach((r) => rulesUsed.add(r));
  if (statsResult.unsupportedCount > 0) {
    warnings.push({
      code: "EFFECTS_NOT_CALCULATED",
      message: `${statsResult.unsupportedCount} effect${statsResult.unsupportedCount === 1 ? " isn't" : "s aren't"} calculated (conditional or other mechanics). See effect coverage.`,
    });
  }
  for (const name of statsResult.setMods) {
    warnings.push({
      code: "SET_BONUS_NOT_CALCULATED",
      message: `${name} belongs to a mod set; its set bonus isn't calculated.`,
    });
  }

  return {
    valid: errors.length === 0,
    capacity: { base, auraBonus: aura, maximum, used, remaining },
    slots,
    arcanes: extras.arcanes,
    shards: extras.shards,
    forma,
    stats: statsResult.stats,
    statLines: statsResult.lines,
    errors,
    warnings: dedupe(warnings),
    coverage: statsResult.coverage,
    rules: [...rulesUsed].map((key) => ({
      ruleId: RULES[key].id,
      summary: RULES[key].summary,
      status: RULES[key].status,
    })),
    calculationVersion: CALCULATION_VERSION,
  };
}

function dedupe(issues: BuildIssue[]): BuildIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.code}|${i.slotId ?? ""}|${i.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function emptyResult(errors: BuildIssue[]): BuildCalculationResult {
  return {
    valid: false,
    capacity: { base: 0, auraBonus: 0, maximum: 0, used: 0, remaining: 0 },
    slots: [],
    arcanes: [],
    shards: [],
    forma: { forma: 0, "umbra-forma": 0, "omni-forma": 0, total: 0 },
    stats: {},
    statLines: [],
    errors,
    warnings: [],
    coverage: [],
    rules: [],
    calculationVersion: CALCULATION_VERSION,
  };
}
