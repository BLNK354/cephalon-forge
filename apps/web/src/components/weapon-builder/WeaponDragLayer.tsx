"use client";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDndContext,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import type { ReactNode } from "react";
import { ArcaneCardFace, ModCardFace } from "@/components/game/ItemCards";
import { COLLECTION_DROP_ID, type DragItem } from "@/components/builder/drag";
import { canDropOnWeapon } from "./drag";
import {
  useWeaponCalculation,
  useWeaponCatalog,
  useWeaponEditor,
  useWeaponEditorStore,
} from "./WeaponEditorContext";

const topmost: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const collection = hits.find((h) => h.id === COLLECTION_DROP_ID);
  return collection ? [collection] : hits;
};

/** Drag and drop for the weapon editor. Every action also works by selecting a slot. */
export function WeaponDragLayer({ children }: { children: ReactNode }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );
  const store = useWeaponEditorStore();
  const result = useWeaponCalculation();
  const { modById, arcaneById } = useWeaponCatalog();
  const weapon = useWeaponEditor((s) => s.weapon);

  function onDragEnd({ active, over }: DragEndEvent) {
    const item = active.data.current as DragItem | undefined;
    if (!item || !over) return;
    const actions = store.getState();
    const slotId = String(over.id);
    if (slotId === COLLECTION_DROP_ID) {
      if (item.type === "mod" && item.from) actions.remove(item.from);
      if (item.type === "arcane" && item.from) actions.equipArcane(item.from, null);
      return;
    }
    if (!canDropOnWeapon(item, slotId, { result, modById, weapon, arcaneById })) return;
    if (item.type === "forma" || item.type === "shard" || item.from === slotId) return;
    actions.selectSlot(slotId);
    if (item.type === "mod") {
      if (item.from) actions.moveMod(item.from, slotId);
      else actions.equip(slotId, item.id, modById.get(item.id)?.maxRank ?? 0);
    } else {
      actions.equipArcane(slotId, item.id, arcaneById.get(item.id)?.maxRank ?? 0);
    }
  }

  return (
    <DndContext
      id="weapon-editor"
      sensors={sensors}
      collisionDetection={topmost}
      autoScroll={{ threshold: { x: 0, y: 0.05 } }}
      onDragEnd={onDragEnd}
    >
      {children}
      <DragOverlay dropAnimation={null} zIndex={80}>
        <DraggedCard />
      </DragOverlay>
    </DndContext>
  );
}

function DraggedCard() {
  const { active } = useDndContext();
  const { modById, arcaneById } = useWeaponCatalog();
  const item = active?.data.current as DragItem | undefined;
  if (!item) return null;
  const mod = item.type === "mod" ? modById.get(item.id) : undefined;
  const arcane = item.type === "arcane" ? arcaneById.get(item.id) : undefined;
  return (
    <div className="held-item w-32 cursor-grabbing">
      {mod && <ModCardFace mod={mod} folder="weapon-mods" />}
      {arcane && <ArcaneCardFace arcane={arcane} folder="weapon-arcanes" />}
    </div>
  );
}
