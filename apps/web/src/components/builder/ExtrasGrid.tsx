"use client";

import type { ArcaneSlotResult, ShardSlotResult } from "@cephalon-forge/build-engine";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass, ShardGem } from "@/components/game/ItemCards";
import { tiltHandlers } from "@/components/game/tilt";
import type { DragItem } from "./drag";
import { useDragItem, useSlotDrop } from "./DragLayer";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { SHARD_STYLE, slotLabel } from "./labels";
import { RankPips, slotState, UnequipButton } from "./SlotParts";

type Fits = (item: DragItem, slotId: string) => boolean;

function ArcaneSlotCard(props: { slot: ArcaneSlotResult; hasError: boolean; fits: Fits }) {
  const { slot, hasError } = props;
  const selected = useEditor((s) => s.selectedSlotId === slot.slotId);
  const selectSlot = useEditor((s) => s.selectSlot);
  const equipArcane = useEditor((s) => s.equipArcane);
  const { arcaneById } = useEditorCatalog();
  const arcane = slot.arcaneId ? arcaneById.get(slot.arcaneId) : undefined;
  const { dropRef, ...drop } = useSlotDrop(slot.slotId, (item) => props.fits(item, slot.slotId));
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
        aria-label={`${slotLabel(slot.slotId)}: ${arcane ? `${arcane.name} rank ${slot.rank}` : "empty"}${hasError ? ", has a problem" : ""}`}
        className={`slot tilt h-28 w-full ${arcane ? rarityClass(arcane.rarity) : ""} ${slotState({ selected, hasError, drop, ready: drop.ready, dragging: isDragging })}`}
      >
        <span className="relative flex h-full flex-col items-center p-2 text-center">
          <span className="self-start text-xs text-slate-400">{slotLabel(slot.slotId)}</span>
          {arcane ? (
            <span
              key={arcane.id}
              className="slot-fill flex min-h-0 w-full flex-1 flex-col items-center"
            >
              <GameArt
                folder="arcanes"
                id={arcane.id}
                eager
                className="-mt-3 min-h-0 w-full flex-1 object-contain"
              />
              <span className="block w-full truncate text-sm font-semibold text-(--rarity)">
                {arcane.name}
              </span>
              <RankPips rank={slot.rank} max={arcane.maxRank} />
            </span>
          ) : (
            <span
              aria-hidden
              className="mt-1 h-12 w-12 rounded-full border-2 border-dashed border-slate-700"
            />
          )}
        </span>
      </button>
      {arcane && (
        <UnequipButton name={arcane.name} onClick={() => equipArcane(slot.slotId, null)} />
      )}
    </div>
  );
}

export function ArcaneSlots({ fits }: { fits: Fits }) {
  const result = useCalculation();
  const problems = new Set(result.errors.map((e) => e.slotId));
  return result.arcanes.map((s) => (
    <ArcaneSlotCard key={s.slotId} slot={s} hasError={problems.has(s.slotId)} fits={fits} />
  ));
}

function ShardSocket({ slot, hasError }: { slot: ShardSlotResult; hasError: boolean }) {
  const selected = useEditor((s) => s.selectedSlotId === slot.slotId);
  const draftId = useEditor((s) =>
    s.shardDraft?.slotId === slot.slotId ? s.shardDraft.shardId : null,
  );
  const selectSlot = useEditor((s) => s.selectSlot);
  const socketShard = useEditor((s) => s.socketShard);
  const { shardById } = useEditorCatalog();
  const shard = slot.shardId ? shardById.get(slot.shardId) : undefined;
  const draft = draftId ? shardById.get(draftId) : undefined;
  const shown = draft ?? shard;
  const effect = shard?.effects.find((e) => e.id === slot.effectId);
  const { dropRef, ...drop } = useSlotDrop(slot.slotId, (item) => item.type === "shard");
  const { dragRef, handlers, isDragging } = useDragItem(
    slot.slotId,
    shard && !draft ? { type: "shard", id: shard.id, from: slot.slotId } : null,
  );
  const summary = shard ? `${shard.name}, ${effect?.text ?? "no effect chosen"}` : "empty";

  return (
    <div ref={dropRef} className="group relative min-w-0">
      <button
        ref={dragRef}
        {...handlers}
        type="button"
        onClick={() => selectSlot(slot.slotId)}
        aria-pressed={selected}
        aria-label={`${slotLabel(slot.slotId)}: ${summary}${hasError ? ", has a problem" : ""}`}
        title={summary}
        className="block w-full cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        <span
          className={`shard-socket ${slotState({ selected, hasError, drop, ready: drop.ready, dragging: isDragging })}`}
        >
          {shown && (
            <span key={shown.id} className={draft ? "animate-pulse" : "slot-fill"}>
              <ShardGem shard={shown} className="h-full w-full" />
            </span>
          )}
        </span>
        <span
          className={`mt-1 line-clamp-2 text-[11px] leading-tight ${draft ? "text-amber-200" : shard ? SHARD_STYLE[shard.color].text : "text-slate-400"}`}
        >
          {draft ? "Choose effect" : (effect?.text ?? slotLabel(slot.slotId))}
        </span>
      </button>
      {shard && !draft && (
        <UnequipButton name={shard.name} onClick={() => socketShard(slot.slotId, null)} />
      )}
    </div>
  );
}

/** The five Archon Shard sockets, set into the platform the Warframe stands on. */
export function ShardSockets() {
  const result = useCalculation();
  const problems = new Set(result.errors.map((e) => e.slotId));
  return (
    <section aria-labelledby="shards-heading">
      <h2 id="shards-heading" className="sr-only">
        Archon Shards
      </h2>
      <div className="grid grid-cols-5 gap-2 text-center">
        {result.shards.map((s) => (
          <ShardSocket key={s.slotId} slot={s} hasError={problems.has(s.slotId)} />
        ))}
      </div>
    </section>
  );
}
