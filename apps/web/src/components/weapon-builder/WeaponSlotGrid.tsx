"use client";

import {
  MODULAR_ARCANE_SLOT,
  type ArcaneSlotResult,
  type WeaponSlotResult,
} from "@cephalon-forge/build-engine";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { tiltHandlers } from "@/components/game/tilt";
import type { DragItem } from "@/components/builder/drag";
import { useDragItem, useSlotDrop } from "@/components/builder/DragLayer";
import { polarityLabel, RELATION_COLOR, slotLabel } from "@/components/builder/labels";
import { RankPips, slotState, UnequipButton } from "@/components/builder/SlotParts";
import { canDropOnWeapon } from "./drag";
import { RIVEN_MOD_ID } from "@cephalon-forge/shared";
import { rivenName } from "./RivenEditor";
import { useWeaponCalculation, useWeaponCatalog, useWeaponEditor } from "./WeaponEditorContext";

type Fits = (item: DragItem, slotId: string) => boolean;

function ModSlot({
  slot,
  hasError,
  fits,
}: {
  slot: WeaponSlotResult;
  hasError: boolean;
  fits: Fits;
}) {
  const selected = useWeaponEditor((s) => s.selectedSlotId === slot.slotId);
  const selectSlot = useWeaponEditor((s) => s.selectSlot);
  const remove = useWeaponEditor((s) => s.remove);
  const { modById } = useWeaponCatalog();
  const weapon = useWeaponEditor((s) => s.weapon);
  const isRiven = slot.modId === RIVEN_MOD_ID;
  // The Riven shows like a mod: its own name and colour, no picture, ranks to 8.
  const mod = isRiven
    ? { id: RIVEN_MOD_ID, name: rivenName(weapon), rarity: "Riven", maxRank: 8 }
    : slot.modId
      ? modById.get(slot.modId)
      : undefined;
  const formaApplied = slot.polarity !== slot.defaultPolarity;
  const { dropRef, ...drop } = useSlotDrop(slot.slotId, (item) => fits(item, slot.slotId));
  const { dragRef, handlers, isDragging } = useDragItem(
    slot.slotId,
    mod && !isRiven ? { type: "mod", id: mod.id, from: slot.slotId } : null,
  );
  const label = slotLabel(slot.slotId);

  return (
    <div ref={dropRef} className="group relative hover:z-10" {...tiltHandlers}>
      <button
        ref={dragRef}
        {...handlers}
        type="button"
        onClick={() => selectSlot(slot.slotId)}
        aria-pressed={selected}
        aria-label={`${label}: ${mod ? `${mod.name} rank ${slot.rank}` : "empty"}, ${polarityLabel(slot.polarity)}${hasError ? ", has a problem" : ""}`}
        className={`slot tilt h-28 w-full text-left ${mod ? rarityClass(mod.rarity) : ""} ${slotState({ selected, hasError, drop, ready: drop.ready, dragging: isDragging })}`}
      >
        {isRiven && (
          <span className="slot-fill absolute inset-0 bg-linear-to-b from-violet-900/70 to-slate-950" />
        )}
        {mod && !isRiven && (
          <span key={mod.id} className="slot-fill absolute inset-0 overflow-hidden">
            <GameArt
              folder="weapon-mods"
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
    </div>
  );
}

function ArcaneSlot({
  slot,
  hasError,
  fits,
}: {
  slot: ArcaneSlotResult;
  hasError: boolean;
  fits: Fits;
}) {
  const selected = useWeaponEditor((s) => s.selectedSlotId === slot.slotId);
  const selectSlot = useWeaponEditor((s) => s.selectSlot);
  const equipArcane = useWeaponEditor((s) => s.equipArcane);
  const { arcaneById } = useWeaponCatalog();
  const kind = useWeaponEditor((s) => s.weapon.modular?.kind);
  const arcane = slot.arcaneId ? arcaneById.get(slot.arcaneId) : undefined;
  // A Kitgun or Zaw has a second slot for its own arcanes.
  const label =
    slot.slotId === MODULAR_ARCANE_SLOT ? `${kind === "zaw" ? "Zaw" : "Kitgun"} arcane` : "Arcane";
  const { dropRef, ...drop } = useSlotDrop(slot.slotId, (item) => fits(item, slot.slotId));
  const { dragRef, handlers, isDragging } = useDragItem(
    slot.slotId,
    arcane ? { type: "arcane", id: arcane.id, from: slot.slotId } : null,
  );
  return (
    <div ref={dropRef} className="group relative hover:z-10" {...tiltHandlers}>
      <button
        ref={dragRef}
        {...handlers}
        type="button"
        onClick={() => selectSlot(slot.slotId)}
        aria-pressed={selected}
        aria-label={`${label}: ${arcane ? `${arcane.name} rank ${slot.rank}` : "empty"}${hasError ? ", has a problem" : ""}`}
        className={`slot tilt flex h-28 w-full flex-col items-center justify-center gap-1 p-2 ${arcane ? rarityClass(arcane.rarity) : ""} ${slotState({ selected, hasError, drop, ready: drop.ready, dragging: isDragging })}`}
      >
        <span className="absolute top-2 left-2 text-xs text-slate-400">{label}</span>
        {arcane ? (
          <>
            <GameArt
              folder="weapon-arcanes"
              id={arcane.id}
              eager
              className="h-12 w-12 object-contain"
            />
            <span className="block max-w-full truncate text-sm font-semibold text-(--rarity)">
              {arcane.name}
            </span>
            <RankPips rank={slot.rank} max={arcane.maxRank} />
          </>
        ) : (
          <span className="text-2xl text-slate-700" aria-hidden>
            ◇
          </span>
        )}
      </button>
      {arcane && (
        <UnequipButton name={arcane.name} onClick={() => equipArcane(slot.slotId, null)} />
      )}
    </div>
  );
}

/** Stance, Exilus and arcane on top, then the eight mod slots. */
export function WeaponSlotGrid() {
  const result = useWeaponCalculation();
  const { modById, arcaneById } = useWeaponCatalog();
  const weapon = useWeaponEditor((s) => s.weapon);
  const errorSlots = new Set(result.errors.map((e) => e.slotId).filter(Boolean));
  const fits: Fits = (item, slotId) =>
    canDropOnWeapon(item, slotId, { result, modById, weapon, arcaneById });

  return (
    <section aria-label="Mod and arcane slots" className="slot-wall space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {result.slots
          .filter((s) => s.kind !== "normal")
          .map((s) => (
            <ModSlot key={s.slotId} slot={s} hasError={errorSlots.has(s.slotId)} fits={fits} />
          ))}
        {result.arcanes.map((s) => (
          <ArcaneSlot key={s.slotId} slot={s} hasError={errorSlots.has(s.slotId)} fits={fits} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {result.slots
          .filter((s) => s.kind === "normal")
          .map((s) => (
            <ModSlot key={s.slotId} slot={s} hasError={errorSlots.has(s.slotId)} fits={fits} />
          ))}
      </div>
    </section>
  );
}
