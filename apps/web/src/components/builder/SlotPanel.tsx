"use client";

import { SETTABLE_POLARITIES, UMBRA, type SlotResult } from "@cephalon-forge/build-engine";
import { ArcanePanel } from "./ArcanePanel";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { EmptyHint, PanelFrame, RankControl, RemoveButton } from "./PanelParts";
import { ShardPanel } from "./ShardPanel";
import { polarityLabel, RELATION_COLOR, RELATION_TEXT } from "./labels";
import { WhyPanel } from "./WhyPanel";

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

/** Details and controls for the selected slot. */
export function SlotPanel() {
  const selectedSlotId = useEditor((s) => s.selectedSlotId);
  const result = useCalculation();
  const slot = result.slots.find((s) => s.slotId === selectedSlotId);
  if (slot) return <ModPanel slot={slot} />;
  const arcane = result.arcanes.find((s) => s.slotId === selectedSlotId);
  if (arcane) return <ArcanePanel key={arcane.slotId} slot={arcane} />;
  const shard = result.shards.find((s) => s.slotId === selectedSlotId);
  if (shard) return <ShardPanel key={shard.slotId} slot={shard} />;
  return null;
}

function ModPanel({ slot }: { slot: SlotResult }) {
  const remove = useEditor((s) => s.remove);
  const changeRank = useEditor((s) => s.changeRank);
  const { modById } = useEditorCatalog();
  const mod = slot.modId ? modById.get(slot.modId) : undefined;
  const rankText = mod?.rankDescriptions?.[slot.rank];

  return (
    <PanelFrame slotId={slot.slotId}>
      {mod ? (
        <div className="space-y-4">
          <div>
            <p className="font-medium text-slate-100">{mod.name}</p>
            <p className="text-xs text-slate-400">
              {polarityLabel(mod.polarity)} · {mod.rarity}
            </p>
            {rankText && (
              <ul className="mt-2 space-y-0.5 text-sm whitespace-pre-line text-slate-300">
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
          <RankControl
            rank={slot.rank}
            maxRank={mod.maxRank}
            onChange={(rank) => changeRank(slot.slotId, rank)}
          />
          <RemoveButton onClick={() => remove(slot.slotId)}>Remove mod</RemoveButton>
          <WhyPanel slotId={slot.slotId} kind="mod" />
        </div>
      ) : (
        <EmptyHint>Choose a mod from the collection, or drag one onto the slot.</EmptyHint>
      )}

      <PolarityControl slot={slot} />
    </PanelFrame>
  );
}
