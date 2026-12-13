"use client";

import type { ReactNode } from "react";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { SHARD_STYLE, slotLabel } from "./labels";

function ExtraCard(props: {
  slotId: string;
  /** Text for screen readers: what's in the slot. */
  summary: string;
  problem: boolean;
  children: ReactNode;
}) {
  const selected = useEditor((s) => s.selectedSlotId === props.slotId);
  const selectSlot = useEditor((s) => s.selectSlot);
  const border = props.problem
    ? "border-rose-500/70"
    : selected
      ? "border-cyan-400 bg-cyan-400/5"
      : "border-slate-800 hover:border-slate-600";
  return (
    <button
      type="button"
      onClick={() => selectSlot(props.slotId)}
      aria-pressed={selected}
      aria-label={`${slotLabel(props.slotId)}: ${props.summary}${props.problem ? ", has a problem" : ""}`}
      className={`flex min-h-20 w-full min-w-0 flex-col justify-between rounded-lg border bg-slate-900/70 p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${border}`}
    >
      <span className="text-xs text-slate-400">{slotLabel(props.slotId)}</span>
      {props.children}
    </button>
  );
}

const empty = <span className="mt-2 block text-sm text-slate-500">Empty</span>;

/** Arcane and Archon Shard slots. Neither uses mod capacity. */
export function ExtrasGrid() {
  const result = useCalculation();
  const { arcaneById, shardById } = useEditorCatalog();
  const problems = new Set(result.errors.map((e) => e.slotId));

  return (
    <>
      <section aria-labelledby="arcanes-heading">
        <h2 id="arcanes-heading" className="text-sm font-semibold text-slate-200">
          Arcanes
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {result.arcanes.map((s) => {
            const arcane = s.arcaneId ? arcaneById.get(s.arcaneId) : undefined;
            return (
              <ExtraCard
                key={s.slotId}
                slotId={s.slotId}
                summary={arcane ? `${arcane.name} rank ${s.rank}` : "empty"}
                problem={problems.has(s.slotId)}
              >
                {arcane ? (
                  <span className="mt-2 block">
                    <span className="block truncate text-sm font-medium text-slate-100">
                      {arcane.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      Rank {s.rank}/{arcane.maxRank}
                    </span>
                  </span>
                ) : (
                  empty
                )}
              </ExtraCard>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="shards-heading">
        <h2 id="shards-heading" className="text-sm font-semibold text-slate-200">
          Archon Shards
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {result.shards.map((s) => {
            const shard = s.shardId ? shardById.get(s.shardId) : undefined;
            const effect = shard?.effects.find((e) => e.id === s.effectId);
            const style = shard && SHARD_STYLE[shard.color];
            return (
              <ExtraCard
                key={s.slotId}
                slotId={s.slotId}
                summary={shard ? `${shard.name}, ${effect?.text ?? "no effect chosen"}` : "empty"}
                problem={problems.has(s.slotId)}
              >
                {shard && style ? (
                  <span className="mt-2 block min-w-0">
                    <span className={`flex items-center gap-1.5 text-sm font-medium ${style.text}`}>
                      <span
                        aria-hidden
                        className={`h-2.5 w-2.5 shrink-0 rotate-45 ${style.gem} ${shard.tauforged ? "ring-2 ring-amber-100/80" : ""}`}
                      />
                      {style.label}
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-xs text-slate-400">
                      {effect?.text ?? "No effect chosen"}
                    </span>
                  </span>
                ) : (
                  empty
                )}
              </ExtraCard>
            );
          })}
        </div>
      </section>
    </>
  );
}
