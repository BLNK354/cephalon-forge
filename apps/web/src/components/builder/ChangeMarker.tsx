"use client";

import { useState } from "react";

/**
 * Pops up over a number for a moment after it changes, showing by how much: green when it got
 * better, red when it got worse. Put it inside a `relative` element holding the number.
 */
export function ChangeMarker(props: {
  value: number;
  /** For times and costs, where going down is good. */
  lowerIsBetter?: boolean;
  /** Formats the size of the change; two decimals at most otherwise. */
  format?: (change: number) => string;
  /** Pin it to the top-right corner of the `relative` cell instead, for narrow grid cells. */
  corner?: boolean;
}) {
  const [last, setLast] = useState(props.value);
  const [change, setChange] = useState<{ delta: number; id: number } | null>(null);
  // Derived from the previous render's value, so no effect is needed.
  if (props.value !== last) {
    setLast(props.value);
    setChange({ delta: props.value - last, id: (change?.id ?? 0) + 1 });
  }
  if (!change || !Number.isFinite(change.delta) || Math.abs(change.delta) < 1e-9) return null;
  const up = change.delta > 0;
  const better = up !== Boolean(props.lowerIsBetter);
  const size = Math.abs(change.delta);
  return (
    <span
      key={change.id}
      aria-hidden="true"
      className={`change-marker ${props.corner ? "change-marker-corner " : ""}${better ? "text-emerald-300" : "text-rose-300"}`}
    >
      {up ? "▲" : "▼"} {props.format ? props.format(size) : String(Math.round(size * 100) / 100)}
    </span>
  );
}
