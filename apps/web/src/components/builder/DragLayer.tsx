"use client";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDndContext,
  useDndMonitor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useRef, type ReactNode } from "react";
import { UMBRA, UNIVERSAL } from "@cephalon-forge/build-engine";
import { ArcaneCardFace, ModCardFace, ShardGem } from "@/components/game/ItemCards";
import { GameArt } from "@/components/game/GameArt";
import type { FormaToken } from "@/stores/buildEditor";
import { canDrop, COLLECTION_DROP_ID, type DragItem } from "./drag";
import { useCalculation, useEditor, useEditorCatalog, useEditorStore } from "./EditorContext";

/** Puts a Forma on a slot. A plain Forma then asks which polarity to add. */
export function useApplyForma() {
  const askPolarity = useEditor((s) => s.askPolarity);
  const changePolarity = useEditor((s) => s.changePolarity);
  const selectSlot = useEditor((s) => s.selectSlot);
  const { slots } = useCalculation();
  return (token: FormaToken, slotId: string) => {
    if (token === "forma") return askPolarity(slotId);
    const polarity = token === "umbra-forma" ? UMBRA : UNIVERSAL;
    const isDefault = slots.find((s) => s.slotId === slotId)?.defaultPolarity === polarity;
    selectSlot(slotId);
    changePolarity(slotId, isDefault ? null : polarity);
  };
}

/** On phones the collection covers part of the slots; what's behind it isn't a target. */
const topmost: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const collection = hits.find((h) => h.id === COLLECTION_DROP_ID);
  return collection ? [collection] : hits;
};

/**
 * Drag and drop for the whole editor. Dragging is only for mouse and touch: every
 * action also works by selecting a slot and pressing a card, which is how keyboard
 * and screen reader users do it.
 */
export function DragLayer({ children }: { children: ReactNode }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Hold to pick up, so a swipe still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );
  const store = useEditorStore();
  const result = useCalculation();
  const { modById, arcaneById } = useEditorCatalog();
  const warframe = useEditor((s) => s.warframe);
  const applyForma = useApplyForma();

  function onDragEnd({ active, over }: DragEndEvent) {
    const item = active.data.current as DragItem | undefined;
    if (!item || !over) return;
    const actions = store.getState();
    const slotId = String(over.id);

    if (slotId === COLLECTION_DROP_ID) {
      if (item.type === "forma" || !item.from) return;
      if (item.type === "mod") actions.remove(item.from);
      if (item.type === "arcane") actions.equipArcane(item.from, null);
      if (item.type === "shard") actions.socketShard(item.from, null);
      return;
    }
    if (!canDrop(item, slotId, { result, modById, warframe })) return;
    if (item.type === "forma") return applyForma(item.id, slotId);
    if (item.from === slotId) return;

    if (item.type === "shard" && !item.from) return actions.draftShard(slotId, item.id);
    actions.selectSlot(slotId);
    if (item.type === "mod") {
      if (item.from) actions.moveMod(item.from, slotId);
      else actions.equip(slotId, item.id, modById.get(item.id)?.maxRank ?? 0);
    } else if (item.type === "arcane") {
      if (item.from) actions.moveArcane(item.from, slotId);
      else actions.equipArcane(slotId, item.id, arcaneById.get(item.id)?.maxRank ?? 0);
    } else if (item.from) {
      actions.moveShard(item.from, slotId);
    }
  }

  return (
    <DndContext
      id="build-editor"
      sensors={sensors}
      collisionDetection={topmost}
      // Only at the very edge: on phones the cards sit near the bottom of the screen, and
      // the default would scroll the slots away as soon as one is picked up.
      autoScroll={{ threshold: { x: 0, y: 0.05 } }}
      onDragEnd={onDragEnd}
    >
      {children}
      {/* No fly-back: the slot plays its own landing animation. */}
      <DragOverlay dropAnimation={null} zIndex={80}>
        <DraggedItem />
      </DragOverlay>
    </DndContext>
  );
}

/** The card in the player's hand. It leans in the direction it's moving. */
function DraggedItem() {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const { active } = useDndContext();
  const { modById, arcaneById, shardById } = useEditorCatalog();
  useDndMonitor({
    onDragMove({ delta }) {
      const speed = Math.max(-1, Math.min(1, (delta.x - last.current) / 24));
      last.current = delta.x;
      ref.current?.style.setProperty("--lean", speed.toFixed(2));
    },
  });

  const item = active?.data.current as DragItem | undefined;
  if (!item) return null;
  let face: ReactNode = null;
  if (item.type === "mod") {
    const mod = modById.get(item.id);
    face = mod && <ModCardFace mod={mod} />;
  } else if (item.type === "arcane") {
    const arcane = arcaneById.get(item.id);
    face = arcane && <ArcaneCardFace arcane={arcane} />;
  } else if (item.type === "shard") {
    const shard = shardById.get(item.id);
    face = shard && <ShardGem shard={shard} className="h-24 w-24" />;
  } else {
    face = (
      <GameArt
        folder="items"
        id={item.id}
        className="h-24 w-24 object-contain"
        fallback={<span className="rounded bg-amber-300 px-3 py-2 text-slate-950">Forma</span>}
      />
    );
  }
  return (
    <div ref={ref} className="held-item cursor-grabbing">
      <div className={item.type === "mod" || item.type === "arcane" ? "w-32" : "w-24"}>{face}</div>
    </div>
  );
}

/**
 * Makes an element draggable. Spread `handlers` on it and pass it `dragRef`.
 * `key` must be unique on the page.
 */
export function useDragItem(key: string, item: DragItem | null, disabled = false) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `drag:${key}`,
    data: item ?? undefined,
    disabled: disabled || !item,
  });
  return { dragRef: setNodeRef, handlers: listeners, isDragging };
}

/** Makes an element a drop target, and says whether the item in hand fits there. */
export function useSlotDrop(slotId: string, fits: (item: DragItem) => boolean) {
  const { setNodeRef, isOver, active } = useDroppable({ id: slotId });
  const item = active?.data.current as DragItem | undefined;
  const ready = Boolean(item && fits(item));
  return {
    dropRef: setNodeRef,
    ready,
    over: isOver && ready,
    blocked: isOver && Boolean(item) && !ready,
  };
}
