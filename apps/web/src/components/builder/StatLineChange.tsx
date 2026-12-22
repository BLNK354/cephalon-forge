"use client";

import type { StatLine } from "@cephalon-forge/build-engine";
import { ChangeMarker } from "./ChangeMarker";

/** The number a row shows, to mark how much it changed. */
function shownNumber(line: StatLine): number {
  if (line.unit === "count") return line.flat;
  if (line.unit === "percent" || line.unit === "multiplier") return line.value ?? 0;
  return line.bonus;
}

function changeText(line: StatLine, change: number): string {
  if (line.unit === "count") return String(change);
  if (line.unit === "multiplier") return change.toFixed(2);
  return `${Math.round(change * 1000) / 10}%`;
}

/**
 * The ▲/▼ marker for a Warframe stat row. Takes only the line, so server pages (a shared build)
 * can render the stats panel too.
 */
export function StatLineChange({ line }: { line: StatLine }) {
  return <ChangeMarker value={shownNumber(line)} format={(c) => changeText(line, c)} />;
}
