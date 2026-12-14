import type { StatLine } from "@cephalon-forge/build-engine";

export const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
export const signedPct = (n: number) => `${n >= 0 ? "+" : ""}${pct(n)}`;

/** A stat's value the way the panels show it. */
export function statValue(line: StatLine): string {
  if (line.unit === "percent") return pct(line.value ?? 1);
  if (line.unit === "multiplier") return (line.value ?? 0).toFixed(2);
  if (line.unit === "count") return `+${line.flat}`;
  if (line.flat === 0) return signedPct(line.bonus);
  if (line.bonus === 0) return `+${line.flat}`;
  return `${signedPct(line.bonus)}, +${line.flat}`;
}
