import { formaKindFor, type FormaKind } from "./polarity";

export type FormaCount = Record<FormaKind, number> & { total: number };

/**
 * Minimum Forma needed to turn the default polarities into the target ones.
 * Polarities can be swapped between slots for free, so only the multiset
 * matters: every target polarity not covered by an existing default polarity
 * costs one Forma of the matching kind. Removing a polarity costs nothing extra
 * because it's always replaced or left unused.
 */
export function countForma(defaults: (string | null)[], targets: (string | null)[]): FormaCount {
  const available = new Map<string, number>();
  for (const p of defaults) if (p) available.set(p, (available.get(p) ?? 0) + 1);

  const count: FormaCount = { forma: 0, "umbra-forma": 0, "omni-forma": 0, total: 0 };
  for (const p of targets) {
    if (!p) continue;
    const left = available.get(p) ?? 0;
    if (left > 0) {
      available.set(p, left - 1);
      continue;
    }
    count[formaKindFor(p)]++;
    count.total++;
  }
  return count;
}
