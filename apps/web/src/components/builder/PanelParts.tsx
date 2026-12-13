"use client";

import type { ReactNode } from "react";
import { useCalculation } from "./EditorContext";
import { slotLabel } from "./labels";

/** Side panel for one selected slot: heading, that slot's problems, then its controls. */
export function PanelFrame({ slotId, children }: { slotId: string; children: ReactNode }) {
  const { errors, warnings } = useCalculation();
  const slotErrors = errors.filter((e) => e.slotId === slotId);
  const noEffect = warnings.filter((w) => w.slotId === slotId && w.code === "SHARD_NO_EFFECT");
  return (
    <section aria-labelledby="slot-panel-heading" className="hud space-y-4 p-4">
      <h2 id="slot-panel-heading" className="hud-title">
        {slotLabel(slotId)} slot
      </h2>
      {slotErrors.length > 0 && (
        <ul className="space-y-1 text-sm text-rose-300" role="alert">
          {slotErrors.map((e) => (
            <li key={e.code + e.message}>{e.message}</li>
          ))}
        </ul>
      )}
      {noEffect.map((w) => (
        <p key={w.message} className="text-sm text-amber-200">
          ⚠ {w.message}
        </p>
      ))}
      {children}
    </section>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-400">{children}</p>;
}

export function RankControl(props: {
  rank: number;
  maxRank: number;
  onChange: (rank: number) => void;
}) {
  return (
    <div>
      <label
        htmlFor="slot-rank"
        className="flex justify-between text-sm font-medium text-slate-300"
      >
        <span>Rank</span>
        <span className="font-mono text-slate-100">
          {props.rank} / {props.maxRank}
        </span>
      </label>
      <input
        id="slot-rank"
        type="range"
        min={0}
        max={props.maxRank}
        step={1}
        value={props.rank}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="mt-2 w-full accent-cyan-400"
      />
    </div>
  );
}

export function RemoveButton(props: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-rose-400 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
    >
      {props.children}
    </button>
  );
}
