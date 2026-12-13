import type {
  ArcaneSlot,
  BuildConfiguration,
  ModSlot,
  ShardSlot,
  Warframe,
} from "@cephalon-forge/shared";
import { slotLayout } from "./slots";

/** A fresh configuration: every slot empty, default polarities, Reactor installed. */
export function createConfiguration(warframe: Warframe): BuildConfiguration {
  return {
    orokinReactor: true,
    slots: slotLayout(warframe).map((s) => ({ slotId: s.slotId, modId: null, rank: 0 })),
    shards: [],
    arcanes: [],
  };
}

function updateSlot(
  config: BuildConfiguration,
  slotId: string,
  change: (slot: ModSlot) => ModSlot,
): BuildConfiguration {
  const exists = config.slots.some((s) => s.slotId === slotId);
  const slots = exists
    ? config.slots.map((s) => (s.slotId === slotId ? change(s) : s))
    : [...config.slots, change({ slotId, modId: null, rank: 0 })];
  return { ...config, slots };
}

/** Puts a mod in a slot at the given rank (removing it when `modId` is null). */
export function setMod(
  config: BuildConfiguration,
  slotId: string,
  modId: string | null,
  rank = 0,
): BuildConfiguration {
  return updateSlot(config, slotId, (s) => ({ ...s, modId, rank: modId ? rank : 0 }));
}

/** Moves a mod to another slot, swapping with whatever is there. Polarities stay with their slots. */
export function moveMod(config: BuildConfiguration, from: string, to: string): BuildConfiguration {
  const held = (slotId: string) => config.slots.find((s) => s.slotId === slotId);
  const a = held(from);
  const b = held(to);
  if (from === to || !a?.modId) return config;
  const placed = setMod(config, to, a.modId, a.rank);
  return setMod(placed, from, b?.modId ?? null, b?.rank ?? 0);
}

/** Moves an arcane to another slot, swapping with whatever is there. */
export function moveArcane(
  config: BuildConfiguration,
  from: string,
  to: string,
): BuildConfiguration {
  const swap = (slotId: string) => (slotId === from ? to : slotId === to ? from : slotId);
  const arcanes = config.arcanes
    .map((s) => ({ ...s, slotId: swap(s.slotId) }))
    .sort((a, b) => a.slotId.localeCompare(b.slotId));
  return { ...config, arcanes };
}

/** Moves a shard to another slot, swapping with whatever is there. */
export function moveShard(
  config: BuildConfiguration,
  from: string,
  to: string,
): BuildConfiguration {
  const swap = (slotId: string) => (slotId === from ? to : slotId === to ? from : slotId);
  const shards = config.shards
    .map((s) => ({ ...s, slotId: swap(s.slotId) }))
    .sort((a, b) => a.slotId.localeCompare(b.slotId));
  return { ...config, shards };
}

export function setRank(
  config: BuildConfiguration,
  slotId: string,
  rank: number,
): BuildConfiguration {
  return updateSlot(config, slotId, (s) => ({ ...s, rank }));
}

/** Applies a polarity to a slot (Forma), or restores the default with `null`. */
export function setPolarity(
  config: BuildConfiguration,
  slotId: string,
  polarity: string | null,
): BuildConfiguration {
  return updateSlot(config, slotId, (s) => {
    const rest: ModSlot = { slotId: s.slotId, modId: s.modId, rank: s.rank };
    return polarity === null ? rest : { ...rest, polarityOverride: polarity };
  });
}

function replaceSlot<T extends { slotId: string }>(list: T[], slotId: string, next: T | null): T[] {
  const others = list.filter((s) => s.slotId !== slotId);
  return (next ? [...others, next] : others).sort((a, b) => a.slotId.localeCompare(b.slotId));
}

/** Equips an arcane at a rank, or empties the slot with `null`. Empty slots aren't stored. */
export function setArcane(
  config: BuildConfiguration,
  slotId: string,
  arcaneId: string | null,
  rank = 0,
): BuildConfiguration {
  const next: ArcaneSlot | null = arcaneId ? { slotId, arcaneId, rank } : null;
  return { ...config, arcanes: replaceSlot(config.arcanes, slotId, next) };
}

/** Sockets a shard with one of its effects, or empties the slot with `null`. */
export function setShard(
  config: BuildConfiguration,
  slotId: string,
  shard: { shardId: string; effectId: string } | null,
): BuildConfiguration {
  const next: ShardSlot | null = shard
    ? { slotId, shardId: shard.shardId, configuration: shard.effectId }
    : null;
  return { ...config, shards: replaceSlot(config.shards, slotId, next) };
}

export function setReactor(config: BuildConfiguration, installed: boolean): BuildConfiguration {
  return { ...config, orokinReactor: installed };
}
