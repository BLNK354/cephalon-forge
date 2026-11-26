import type { BuildConfiguration, ModSlot, Warframe } from "@cephalon-forge/shared";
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

export function setReactor(config: BuildConfiguration, installed: boolean): BuildConfiguration {
  return { ...config, orokinReactor: installed };
}
