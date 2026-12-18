import type { BuildCalculationResult, StatLine } from "./types";
import type { WeaponCalculationResult } from "./weapon";

/** One stat of two builds. `null` where a build doesn't have that line. */
export interface StatComparison {
  statId: string;
  label: string;
  group: StatLine["group"];
  a: StatLine | null;
  b: StatLine | null;
  /**
   * What B has more (or less) than A, in the stat's own unit. `percent` is a fraction of
   * the Warframe's own base value. Null when that base differs, so the two can't be compared.
   */
  change: { percent: number; flat: number } | null;
  /** Which is higher. Null when they're equal, or when one has more percent and the other more flat. */
  higher: "a" | "b" | null;
}

export interface ComparedItem {
  /** The mod, arcane or shard. */
  id: string;
  /** For shards, the chosen effect. */
  effectId: string | null;
  slotId: string;
  rank: number;
}

/** Equipped items, whatever slot they're in. Two of the same shard count as two. */
export interface ItemComparison {
  both: { a: ComparedItem; b: ComparedItem }[];
  onlyA: ComparedItem[];
  onlyB: ComparedItem[];
}

export interface BuildComparison {
  stats: StatComparison[];
  mods: ItemComparison;
  arcanes: ItemComparison;
  shards: ItemComparison;
}

/** Avoids float noise in differences of rounded values. */
const round = (n: number) => Math.round(n * 10000) / 10000;

function compareStat(
  a: StatLine | null,
  b: StatLine | null,
  sameWarframe: boolean,
): StatComparison {
  const line = (a ?? b)!;
  const { statId, label, group, unit } = line;
  const base = { statId, label, group, a, b };
  // These add to a base value that isn't known, and is another one for another Warframe.
  if (unit === "bonus" && !sameWarframe) return { ...base, change: null, higher: null };

  const amount = (l: StatLine | null) =>
    unit === "multiplier"
      ? { percent: 0, flat: l?.value ?? 0 }
      : { percent: l?.bonus ?? 0, flat: l?.flat ?? 0 };
  const [x, y] = [amount(a), amount(b)];
  const change = { percent: round(y.percent - x.percent), flat: round(y.flat - x.flat) };
  const signs = new Set([Math.sign(change.percent), Math.sign(change.flat)]);
  const higher = signs.has(1) && !signs.has(-1) ? "b" : signs.has(-1) && !signs.has(1) ? "a" : null;
  return { ...base, change, higher };
}

function compareItems(a: ComparedItem[], b: ComparedItem[]): ItemComparison {
  const same = (x: ComparedItem, y: ComparedItem) => x.id === y.id && x.effectId === y.effectId;
  const both: ItemComparison["both"] = [];
  const onlyA: ComparedItem[] = [];
  const onlyB = [...b];
  for (const item of a) {
    const i = onlyB.findIndex((other) => same(item, other));
    if (i < 0) onlyA.push(item);
    else both.push({ a: item, b: onlyB.splice(i, 1)[0]! });
  }
  return { both, onlyA, onlyB };
}

function equipped(result: BuildCalculationResult) {
  return {
    mods: result.slots.flatMap(({ modId, slotId, rank }) =>
      modId ? [{ id: modId, effectId: null, slotId, rank }] : [],
    ),
    arcanes: result.arcanes.flatMap(({ arcaneId, slotId, rank }) =>
      arcaneId ? [{ id: arcaneId, effectId: null, slotId, rank }] : [],
    ),
    shards: result.shards.flatMap(({ shardId, effectId, slotId }) =>
      shardId ? [{ id: shardId, effectId, slotId, rank: 0 }] : [],
    ),
  };
}

/** The mods and arcanes of two weapon builds. Their numbers are compared where they're shown. */
export function compareWeaponItems(
  a: WeaponCalculationResult,
  b: WeaponCalculationResult,
): Pick<BuildComparison, "mods" | "arcanes"> {
  const items = (r: WeaponCalculationResult) => ({
    mods: r.slots.flatMap(({ modId, slotId, rank }) =>
      modId ? [{ id: modId, effectId: null, slotId, rank }] : [],
    ),
    arcanes: r.arcanes.flatMap(({ arcaneId, slotId, rank }) =>
      arcaneId ? [{ id: arcaneId, effectId: null, slotId, rank }] : [],
    ),
  });
  const [x, y] = [items(a), items(b)];
  return { mods: compareItems(x.mods, y.mods), arcanes: compareItems(x.arcanes, y.arcanes) };
}

/** Lines two calculated builds up against each other. */
export function compareBuilds(
  a: BuildCalculationResult,
  b: BuildCalculationResult,
  sameWarframe: boolean,
): BuildComparison {
  const ids = [...new Set([...a.statLines, ...b.statLines].map((l) => l.statId))];
  const find = (r: BuildCalculationResult, id: string) =>
    r.statLines.find((l) => l.statId === id) ?? null;
  const [x, y] = [equipped(a), equipped(b)];
  return {
    stats: ids.map((id) => compareStat(find(a, id), find(b, id), sameWarframe)),
    mods: compareItems(x.mods, y.mods),
    arcanes: compareItems(x.arcanes, y.arcanes),
    shards: compareItems(x.shards, y.shards),
  };
}
