"use client";

import { SETTABLE_POLARITIES, UMBRA, type SlotResult } from "@cephalon-forge/build-engine";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { ModPicker } from "./ModPicker";
import { polarityLabel, RELATION_COLOR, RELATION_TEXT, slotLabel } from "./labels";

function PolarityControl({ slot }: { slot: SlotResult }) {
  const changePolarity = useEditor((s) => s.changePolarity);
  const options = SETTABLE_POLARITIES.filter((p) => p !== UMBRA || slot.kind === "normal");
  const value = slot.polarity === slot.defaultPolarity ? "" : (slot.polarity ?? "");

  return (
    <div>
      <label htmlFor="slot-polarity" className="block text-sm font-medium text-slate-300">
        Slot polarity (Forma)
      </label>
      <select
        id="slot-polarity"
        value={value}
        onChange={(e) => changePolarity(slot.slotId, e.target.value || null)}
        className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
      >
        <option value="">Default: {polarityLabel(slot.defaultPolarity)}</option>
        {options
          .filter((p) => p !== slot.defaultPolarity)
          .map((p) => (
            <option key={p} value={p}>
              {polarityLabel(p)}
              {p === UMBRA ? " (Umbra Forma)" : p === "universal" ? " (Omni Forma)" : ""}
            </option>
          ))}
      </select>
    </div>
  );
}

function RankControl({ slot, maxRank }: { slot: SlotResult; maxRank: number }) {
  const changeRank = useEditor((s) => s.changeRank);
  return (
    <div>
      <label htmlFor="mod-rank" className="flex justify-between text-sm font-medium text-slate-300">
        <span>Rank</span>
        <span className="font-mono text-slate-100">
          {slot.rank} / {maxRank}
        </span>
      </label>
      <input
        id="mod-rank"
        type="range"
        min={0}
        max={maxRank}
        step={1}
        value={slot.rank}
        onChange={(e) => changeRank(slot.slotId, Number(e.target.value))}
        className="mt-2 w-full accent-cyan-400"
      />
    </div>
  );
}

/** Details and controls for the selected slot. */
export function SlotPanel() {
  const selectedSlotId = useEditor((s) => s.selectedSlotId);
  const remove = useEditor((s) => s.remove);
  const { modById } = useEditorCatalog();
  const result = useCalculation();
  const slot = result.slots.find((s) => s.slotId === selectedSlotId);
  if (!slot) return null;

  const mod = slot.modId ? modById.get(slot.modId) : undefined;
  const slotErrors = result.errors.filter((e) => e.slotId === slot.slotId);
  const rankText = mod?.rankDescriptions?.[slot.rank];

  return (
    <section
      aria-labelledby="slot-panel-heading"
      className="space-y-5 rounded-lg border border-slate-800 bg-slate-900/60 p-5"
    >
      <h2 id="slot-panel-heading" className="text-sm font-semibold text-slate-200">
        {slotLabel(slot.slotId)} slot
      </h2>

      {mod ? (
        <div className="space-y-4">
          <div>
            <p className="font-medium text-slate-100">{mod.name}</p>
            <p className="text-xs text-slate-400">
              {polarityLabel(mod.polarity)} · {mod.rarity}
            </p>
            {rankText && (
              <ul className="mt-2 space-y-0.5 text-sm text-slate-300">
                {rankText.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            {slot.relation && (
              <p className={`mt-2 text-sm ${RELATION_COLOR[slot.relation]}`}>
                {RELATION_TEXT[slot.relation]}:{" "}
                {slot.drain < 0 ? `adds ${-slot.drain} capacity` : `costs ${slot.drain} capacity`}
              </p>
            )}
          </div>
          <RankControl slot={slot} maxRank={mod.maxRank} />
          <button
            type="button"
            onClick={() => remove(slot.slotId)}
            className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-rose-400 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            Remove mod
          </button>
        </div>
      ) : null}

      {slotErrors.length > 0 && (
        <ul className="space-y-1 text-sm text-rose-300" role="alert">
          {slotErrors.map((e) => (
            <li key={e.code + e.message}>{e.message}</li>
          ))}
        </ul>
      )}

      <PolarityControl slot={slot} />
      <ModPicker key={slot.slotId} slot={slot} />
    </section>
  );
}
