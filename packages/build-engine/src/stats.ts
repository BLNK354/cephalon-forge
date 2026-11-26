import type { Mod, Warframe } from "@cephalon-forge/shared";
import { isLikelySetMod, modEffects, type StatId } from "./effects";
import type { RuleKey } from "./rules/registry";
import type { EffectCoverage, StatLine } from "./types";

interface StatDefinition {
  id: StatId;
  label: string;
  group: "ability" | "survivability" | "movement";
  rules: RuleKey[];
}

export const STAT_DEFINITIONS: StatDefinition[] = [
  {
    id: "abilityStrength",
    label: "Ability Strength",
    group: "ability",
    rules: ["abilityStacking", "noAbilityCaps"],
  },
  {
    id: "abilityDuration",
    label: "Ability Duration",
    group: "ability",
    rules: ["abilityStacking", "noAbilityCaps"],
  },
  {
    id: "abilityEfficiency",
    label: "Ability Efficiency",
    group: "ability",
    rules: ["abilityStacking", "efficiencyCost"],
  },
  {
    id: "abilityRange",
    label: "Ability Range",
    group: "ability",
    rules: ["abilityRangeStacking", "noAbilityCaps"],
  },
  {
    id: "health",
    label: "Health",
    group: "survivability",
    rules: ["survivabilityMods", "rank30BaseStats"],
  },
  {
    id: "shields",
    label: "Shields",
    group: "survivability",
    rules: ["survivabilityMods", "rank30BaseStats"],
  },
  {
    id: "energy",
    label: "Energy",
    group: "survivability",
    rules: ["survivabilityMods", "rank30BaseStats"],
  },
  {
    id: "armor",
    label: "Armor",
    group: "survivability",
    rules: ["survivabilityMods", "rank30BaseStats"],
  },
  { id: "sprintSpeed", label: "Sprint Speed", group: "movement", rules: ["sprintStacking"] },
];

export interface EquippedMod {
  mod: Mod;
  rank: number;
  slotId: string;
}

export interface StatsResult {
  stats: Record<string, number>;
  lines: StatLine[];
  coverage: EffectCoverage[];
  rules: Set<RuleKey>;
  unsupportedCount: number;
  setMods: string[];
}

/** Applies the supported effects of equipped mods to the Warframe's stats. */
export function calculateStats(warframe: Warframe, equipped: EquippedMod[]): StatsResult {
  const bonus = new Map<StatId, number>();
  const coverage: EffectCoverage[] = [];
  const rules = new Set<RuleKey>(["modEffectText"]);
  let unsupportedCount = 0;
  const setMods: string[] = [];

  for (const { mod, rank, slotId } of equipped) {
    const { effects, unsupported } = modEffects(mod, rank);
    for (const e of effects) {
      bonus.set(e.stat, (bonus.get(e.stat) ?? 0) + e.value);
      coverage.push({
        effectId: `${mod.id}:${e.stat}`,
        modId: mod.id,
        slotId,
        text: e.text,
        implementation: "implemented",
        verification: e.stat === "abilityRange" ? "unverified" : "verified",
      });
    }
    for (const text of unsupported) {
      unsupportedCount++;
      coverage.push({
        effectId: `${mod.id}:unsupported`,
        modId: mod.id,
        slotId,
        text,
        implementation: "not_implemented",
        verification: "unverified",
      });
    }
    if (isLikelySetMod(mod)) {
      setMods.push(mod.name);
      rules.add("modSetBonuses");
    }
  }

  const stats: Record<string, number> = {};
  const lines: StatLine[] = [];
  for (const def of STAT_DEFINITIONS) {
    const b = round(bonus.get(def.id) ?? 0);
    def.rules.forEach((r) => rules.add(r));

    if (def.group === "ability") {
      const value = round(1 + b);
      stats[def.id] = value;
      const line: StatLine = {
        statId: def.id,
        label: def.label,
        group: def.group,
        bonus: b,
        value,
        base: 1,
        unit: "percent",
      };
      if (def.id === "abilityEfficiency") {
        line.energyCostMultiplier = round(Math.max(2 - value, 0.25));
        stats.energyCostMultiplier = line.energyCostMultiplier;
      }
      lines.push(line);
    } else if (def.group === "movement") {
      const base = round(warframe.baseStats.sprintSpeed);
      const value = round(base * (1 + b));
      stats[def.id] = value;
      lines.push({
        statId: def.id,
        label: def.label,
        group: def.group,
        bonus: b,
        value,
        base,
        unit: "multiplier",
      });
    } else {
      // Rank 30 base isn't in the data: report the bonus and multiplier only.
      stats[`${def.id}Bonus`] = b;
      lines.push({
        statId: def.id,
        label: def.label,
        group: def.group,
        bonus: b,
        value: null,
        base: null,
        unit: "bonus",
      });
    }
  }

  return { stats, lines, coverage, rules, unsupportedCount, setMods };
}

/** Avoids float noise like 0.30000000000000004 and 0.94999999 in results. */
function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}
