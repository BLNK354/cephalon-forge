import { isPickable, modFamily } from "@cephalon-forge/build-engine";
import type { BuildCalculationResult } from "@cephalon-forge/build-engine";
import type { Mod, Warframe } from "@cephalon-forge/shared";
import type { FormaToken } from "@/stores/buildEditor";

/** What's being dragged. `from` is set when it came out of a slot. */
export type DragItem =
  | { type: "mod"; id: string; from?: string }
  | { type: "arcane"; id: string; from?: string }
  | { type: "shard"; id: string; from?: string }
  | { type: "forma"; id: FormaToken };

/** Drop target that takes items back out of the build. */
export const COLLECTION_DROP_ID = "collection";

/** Whether a Forma can be used on a mod slot. Umbra only goes on the eight normal slots. */
export function formaFits(token: FormaToken, kind: string): boolean {
  return token !== "umbra-forma" || kind === "normal";
}

/** Whether dropping `item` on a slot would do something the game allows. */
export function canDrop(
  item: DragItem,
  slotId: string,
  ctx: {
    result: BuildCalculationResult;
    modById: ReadonlyMap<string, Mod>;
    warframe: Warframe;
  },
): boolean {
  const { result, modById, warframe } = ctx;
  if (item.type === "shard") return result.shards.some((s) => s.slotId === slotId);
  if (item.type === "arcane") {
    if (!result.arcanes.some((s) => s.slotId === slotId)) return false;
    return item.from
      ? true
      : !result.arcanes.some((s) => s.slotId !== slotId && s.arcaneId === item.id);
  }

  const slot = result.slots.find((s) => s.slotId === slotId);
  if (!slot) return false;
  if (item.type === "forma") return formaFits(item.id, slot.kind);

  const mod = modById.get(item.id);
  if (!mod || !isPickable(mod, slot.kind, warframe)) return false;
  if (item.from) {
    // A swap: what's here now has to fit where the dragged mod came from.
    const origin = result.slots.find((s) => s.slotId === item.from);
    const displaced = slot.modId ? modById.get(slot.modId) : undefined;
    return !origin || !displaced || isPickable(displaced, origin.kind, warframe);
  }
  return !result.slots.some((s) => {
    const other = s.modId && s.slotId !== slotId ? modById.get(s.modId) : undefined;
    return other && modFamily(other) === modFamily(mod);
  });
}
