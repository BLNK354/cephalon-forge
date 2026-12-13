import type { BuildConfiguration, Warframe } from "@cephalon-forge/shared";
import { parseEffects, rankEffects } from "./effects";
import type { RuleKey } from "./rules/registry";
import type { EffectSource } from "./stats";
import type { ArcaneSlotResult, BuildIssue, EngineCatalog, ShardSlotResult } from "./types";

/** Slot ids are the same on every Warframe. */
export const ARCANE_SLOTS: readonly string[] = ["arcane-1", "arcane-2"];
export const SHARD_SLOTS: readonly string[] = [
  "shard-1",
  "shard-2",
  "shard-3",
  "shard-4",
  "shard-5",
];

export interface ExtrasResult {
  arcanes: ArcaneSlotResult[];
  shards: ShardSlotResult[];
  /** Effects of everything that passed validation. */
  sources: EffectSource[];
  errors: BuildIssue[];
  warnings: BuildIssue[];
  rules: Set<RuleKey>;
}

/** Validates the arcane and Archon Shard slots and collects their effects. */
export function resolveExtras(
  config: Pick<BuildConfiguration, "arcanes" | "shards">,
  warframe: Warframe,
  catalog: EngineCatalog,
): ExtrasResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const sources: EffectSource[] = [];
  const rules = new Set<RuleKey>();

  const arcaneCfg = indexSlots(config.arcanes, ARCANE_SLOTS, warframe, errors);
  const equipped = new Set<string>();
  const arcanes = ARCANE_SLOTS.map((slotId): ArcaneSlotResult => {
    const cfg = arcaneCfg.get(slotId);
    if (!cfg?.arcaneId) return { slotId, arcaneId: null, rank: 0 };
    rules.add("arcaneSlots");

    const arcane = catalog.arcanes.get(cfg.arcaneId);
    if (!arcane) {
      errors.push({
        code: "UNKNOWN_ARCANE",
        message: `Unknown arcane "${cfg.arcaneId}".`,
        slotId,
      });
      return { slotId, arcaneId: null, rank: 0 };
    }
    const result = { slotId, arcaneId: arcane.id, rank: cfg.rank };
    if (!Number.isInteger(cfg.rank) || cfg.rank < 0 || cfg.rank > arcane.maxRank) {
      errors.push({
        code: "INVALID_RANK",
        message: `${arcane.name} ranks from 0 to ${arcane.maxRank}.`,
        slotId,
      });
      return result;
    }
    if (equipped.has(arcane.id)) {
      errors.push({
        code: "DUPLICATE_ARCANE",
        message: `${arcane.name} can't be equipped twice.`,
        slotId,
      });
      return result;
    }
    equipped.add(arcane.id);

    const parsed = rankEffects(arcane, cfg.rank);
    if (parsed.effects.some((e) => e.stat === "arcaneRevives")) rules.add("arcaneRevives");
    sources.push({ kind: "arcane", id: arcane.id, name: arcane.name, slotId, ...parsed });
    return result;
  });

  const shardCfg = indexSlots(config.shards, SHARD_SLOTS, warframe, errors);
  const shards = SHARD_SLOTS.map((slotId): ShardSlotResult => {
    const cfg = shardCfg.get(slotId);
    if (!cfg?.shardId) return { slotId, shardId: null, effectId: null };
    rules.add("shardSlots");

    const shard = catalog.shards.get(cfg.shardId);
    if (!shard) {
      errors.push({ code: "UNKNOWN_SHARD", message: `Unknown shard "${cfg.shardId}".`, slotId });
      return { slotId, shardId: null, effectId: null };
    }
    const effect = shard.effects.find((e) => e.id === cfg.configuration);
    if (!effect) {
      errors.push({
        code: "INVALID_SHARD_EFFECT",
        message: cfg.configuration
          ? `${shard.name} has no effect "${cfg.configuration}".`
          : `${shard.name} needs an effect.`,
        slotId,
      });
      return { slotId, shardId: shard.id, effectId: null };
    }

    const parsed = parseEffects([effect.text]);
    const flat = parsed.effects.find((e) => e.kind === "flat");
    if (flat) rules.add("shardFlatStats");
    const missing =
      flat?.stat === "shields" && warframe.baseStats.shields === 0
        ? "Shields"
        : flat?.stat === "energy" && warframe.baseStats.energy === 0
          ? "Energy"
          : null;
    if (missing) {
      warnings.push({
        code: "SHARD_NO_EFFECT",
        message: `${warframe.name} has no ${missing}, so "${effect.text}" does nothing.`,
        slotId,
      });
    } else {
      sources.push({ kind: "shard", id: shard.id, name: shard.name, slotId, ...parsed });
    }
    return { slotId, shardId: shard.id, effectId: effect.id };
  });

  return { arcanes, shards, sources, errors, warnings, rules };
}

/** Configured slots by id, reporting slots that don't exist or appear twice. */
function indexSlots<T extends { slotId: string }>(
  slots: T[],
  valid: readonly string[],
  warframe: Warframe,
  errors: BuildIssue[],
): Map<string, T> {
  const byId = new Map<string, T>();
  for (const s of slots) {
    if (!valid.includes(s.slotId)) {
      errors.push({
        code: "INVALID_SLOT",
        message: `Slot "${s.slotId}" doesn't exist on ${warframe.name}.`,
        slotId: s.slotId,
      });
    } else if (byId.has(s.slotId)) {
      errors.push({
        code: "DUPLICATE_SLOT",
        message: `Slot "${s.slotId}" is configured twice.`,
        slotId: s.slotId,
      });
    } else {
      byId.set(s.slotId, s);
    }
  }
  return byId;
}
