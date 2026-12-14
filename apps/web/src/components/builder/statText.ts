import type { StatComparison, StatLine } from "@cephalon-forge/build-engine";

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

export const signed = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 100) / 100}`;

/** How much a stat differs between two builds. */
export function changeText(change: StatComparison["change"]): string {
  if (!change) return "—";
  const parts = [
    change.percent !== 0 && signedPct(change.percent),
    change.flat !== 0 && signed(change.flat),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Same";
}
