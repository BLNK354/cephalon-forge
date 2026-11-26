"use client";

import type { SlotResult } from "@cephalon-forge/build-engine";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { polarityLabel, polarityShort, RELATION_COLOR, slotLabel } from "./labels";

function SlotCard({ slot, hasError }: { slot: SlotResult; hasError: boolean }) {
  const selected = useEditor((s) => s.selectedSlotId === slot.slotId);
  const selectSlot = useEditor((s) => s.selectSlot);
  const { modById } = useEditorCatalog();
  const mod = slot.modId ? modById.get(slot.modId) : undefined;
  const formaApplied = slot.polarity !== slot.defaultPolarity;

  const border = hasError
    ? "border-rose-500/70"
    : selected
      ? "border-cyan-400"
      : "border-slate-800 hover:border-slate-600";

  return (
    <button
      type="button"
      onClick={() => selectSlot(slot.slotId)}
      aria-pressed={selected}
      aria-label={`${slotLabel(slot.slotId)}: ${mod ? `${mod.name} rank ${slot.rank}` : "empty"}, ${polarityLabel(slot.polarity)}${hasError ? ", has a problem" : ""}`}
      className={`flex min-h-24 w-full flex-col justify-between rounded-lg border bg-slate-900/70 p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${border} ${selected ? "bg-cyan-400/5" : ""}`}
    >
      <span className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-400">{slotLabel(slot.slotId)}</span>
        <span
          title={`${polarityLabel(slot.polarity)}${formaApplied ? " (Forma applied)" : ""}`}
          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${formaApplied ? "border-cyan-400/60 text-cyan-200" : "border-slate-700 text-slate-400"}`}
        >
          {polarityShort(slot.polarity)}
        </span>
      </span>
      {mod ? (
        <span className="mt-2 block">
          <span className="block truncate text-sm font-medium text-slate-100">{mod.name}</span>
          <span className="mt-0.5 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              Rank {slot.rank}/{mod.maxRank}
            </span>
            {slot.relation && (
              <span className={`font-mono ${RELATION_COLOR[slot.relation]}`}>
                {slot.drain < 0 ? `+${-slot.drain}` : slot.drain}
              </span>
            )}
          </span>
        </span>
      ) : (
        <span className="mt-2 block text-sm text-slate-500">Empty</span>
      )}
    </button>
  );
}

export function SlotGrid() {
  const result = useCalculation();
  const errorSlots = new Set(result.errors.map((e) => e.slotId).filter(Boolean));
  const top = result.slots.filter((s) => s.kind !== "normal");
  const normal = result.slots.filter((s) => s.kind === "normal");

  return (
    <section aria-label="Mod slots" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {top.map((s) => (
          <SlotCard key={s.slotId} slot={s} hasError={errorSlots.has(s.slotId)} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {normal.map((s) => (
          <SlotCard key={s.slotId} slot={s} hasError={errorSlots.has(s.slotId)} />
        ))}
      </div>
    </section>
  );
}
