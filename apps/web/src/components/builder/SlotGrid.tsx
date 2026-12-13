"use client";

import { STANDARD_POLARITIES, type SlotResult } from "@cephalon-forge/build-engine";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { tiltHandlers } from "@/components/game/tilt";
import { canDrop, formaFits, type DragItem } from "./drag";
import { useApplyForma, useDragItem, useSlotDrop } from "./DragLayer";
import { ArcaneSlots } from "./ExtrasGrid";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { polarityLabel, RELATION_COLOR, slotLabel } from "./labels";
import { RankPips, slotState, UnequipButton } from "./SlotParts";

/** Asks which polarity a plain Forma should add, right on the slot it was used on. */
function PolarityPicker({ slot }: { slot: SlotResult }) {
  const changePolarity = useEditor((s) => s.changePolarity);
  const askPolarity = useEditor((s) => s.askPolarity);
  return (
    <div
      role="dialog"
      aria-label={`Choose a polarity for ${slotLabel(slot.slotId)}`}
      onKeyDown={(e) => e.key === "Escape" && askPolarity(null)}
      className="forma-picker absolute top-1/2 left-1/2 z-50 w-44 rounded-lg border border-amber-200/50 bg-slate-950/95 p-2 shadow-2xl shadow-amber-300/20"
    >
      <div className="grid grid-cols-3 gap-1">
        {STANDARD_POLARITIES.map((p, i) => (
          <button
            key={p}
            type="button"
            autoFocus={i === 0}
            title={polarityLabel(p)}
            aria-label={polarityLabel(p)}
            onClick={() => changePolarity(slot.slotId, p === slot.defaultPolarity ? null : p)}
            className={`flex h-12 items-center justify-center rounded border hover:border-amber-200 hover:bg-amber-200/10 focus-visible:outline-2 focus-visible:outline-amber-200 ${p === slot.polarity ? "border-amber-200/70 text-amber-100" : "border-slate-700 text-slate-200"}`}
          >
            <PolarityGlyph polarity={p} className="h-6 w-6" />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => askPolarity(null)}
        className="mt-1 min-h-8 w-full rounded text-xs text-slate-400 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-amber-200"
      >
        Cancel
      </button>
    </div>
  );
}

function ModSlotCard(props: {
  slot: SlotResult;
  hasError: boolean;
  fits: (item: DragItem, slotId: string) => boolean;
}) {
  const { slot, hasError } = props;
  const selected = useEditor((s) => s.selectedSlotId === slot.slotId);
  const heldForma = useEditor((s) => s.heldForma);
  const choosing = useEditor((s) => s.formaSlotId === slot.slotId);
  const selectSlot = useEditor((s) => s.selectSlot);
  const remove = useEditor((s) => s.remove);
  const applyForma = useApplyForma();
  const { modById } = useEditorCatalog();
  const mod = slot.modId ? modById.get(slot.modId) : undefined;
  const formaApplied = slot.polarity !== slot.defaultPolarity;

  const { dropRef, ...drop } = useSlotDrop(slot.slotId, (item) => props.fits(item, slot.slotId));
  const { dragRef, handlers, isDragging } = useDragItem(
    slot.slotId,
    mod ? { type: "mod", id: mod.id, from: slot.slotId } : null,
  );
  const takesForma = Boolean(heldForma && formaFits(heldForma, slot.kind));
  const label = slotLabel(slot.slotId);

  return (
    <div
      ref={dropRef}
      className={`group relative ${choosing ? "z-40" : "hover:z-10"}`}
      {...tiltHandlers}
    >
      <button
        ref={dragRef}
        {...handlers}
        type="button"
        onClick={() =>
          heldForma && takesForma ? applyForma(heldForma, slot.slotId) : selectSlot(slot.slotId)
        }
        aria-pressed={selected}
        aria-label={`${label}: ${mod ? `${mod.name} rank ${slot.rank}` : "empty"}, ${polarityLabel(slot.polarity)}${hasError ? ", has a problem" : ""}`}
        className={`slot tilt h-28 w-full text-left ${mod ? rarityClass(mod.rarity) : ""} ${slotState({ selected, hasError, drop, ready: drop.ready || takesForma, dragging: isDragging })}`}
      >
        {mod && (
          // Keyed, so a newly placed mod plays the landing animation.
          <span key={mod.id} className="slot-fill absolute inset-0 overflow-hidden">
            <GameArt
              folder="mods"
              id={mod.id}
              eager
              className="h-full w-full object-cover object-[50%_30%]"
            />
            <span className="absolute inset-0 bg-linear-to-t from-slate-950 via-slate-950/60 to-slate-950/10" />
          </span>
        )}
        <span className="relative flex h-full flex-col justify-between p-2">
          <span className="flex items-start justify-between gap-1 text-xs">
            <span
              className={mod ? "rounded-sm bg-slate-950/70 px-1 text-slate-300" : "text-slate-400"}
            >
              {label}
            </span>
            <span
              key={slot.polarity}
              title={`${polarityLabel(slot.polarity)}${formaApplied ? " (Forma applied)" : ""}`}
              className={`flex items-center gap-1 rounded-sm bg-slate-950/80 px-1 py-0.5 ${formaApplied ? "forma-applied text-amber-200" : "text-slate-300"}`}
            >
              {mod && slot.relation && (
                <span className={`font-mono ${RELATION_COLOR[slot.relation]}`}>
                  {slot.drain < 0 ? `+${-slot.drain}` : slot.drain}
                </span>
              )}
              <PolarityGlyph polarity={slot.polarity} className="h-4 w-4" />
            </span>
          </span>
          {mod ? (
            <span className="block text-center">
              <span className="block truncate text-sm font-semibold text-(--rarity)">
                {mod.name}
              </span>
              <RankPips rank={slot.rank} max={mod.maxRank} />
            </span>
          ) : (
            <span className="flex flex-1 items-center justify-center text-slate-700">
              <PolarityGlyph polarity={slot.polarity} className="h-10 w-10" />
            </span>
          )}
        </span>
      </button>
      {mod && <UnequipButton name={mod.name} onClick={() => remove(slot.slotId)} />}
      {choosing && <PolarityPicker slot={slot} />}
    </div>
  );
}

/** Aura, Exilus and arcanes on top, then the eight mod slots, on a curved wall. */
export function SlotGrid() {
  const result = useCalculation();
  const { modById } = useEditorCatalog();
  const warframe = useEditor((s) => s.warframe);
  const errorSlots = new Set(result.errors.map((e) => e.slotId).filter(Boolean));
  const fits = (item: DragItem, slotId: string) =>
    canDrop(item, slotId, { result, modById, warframe });
  const card = (s: SlotResult) => (
    <ModSlotCard key={s.slotId} slot={s} hasError={errorSlots.has(s.slotId)} fits={fits} />
  );

  return (
    <section aria-label="Mod and arcane slots" className="slot-wall space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {result.slots.filter((s) => s.kind !== "normal").map(card)}
        <ArcaneSlots fits={fits} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {result.slots.filter((s) => s.kind === "normal").map(card)}
      </div>
    </section>
  );
}
