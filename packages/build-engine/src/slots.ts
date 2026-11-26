import type { Warframe } from "@cephalon-forge/shared";
import { normalizeSlotPolarity } from "./polarity";

export type SlotKind = "aura" | "exilus" | "normal";

export interface SlotDefinition {
  slotId: string;
  kind: SlotKind;
  /** Pre-installed polarity, normalized. */
  defaultPolarity: string | null;
}

export const NORMAL_SLOT_COUNT = 8;

/**
 * Slot layout for a Warframe. The source lists pre-installed normal polarities
 * without positions, so they're placed on the first slots in source order.
 * Positions don't affect capacity (mods can go in any slot), and the Forma
 * count is computed position-independently.
 */
export function slotLayout(warframe: Warframe): SlotDefinition[] {
  const auraPolarities = warframe.polarities.aura.length ? warframe.polarities.aura : [null];
  const slots: SlotDefinition[] = auraPolarities.map((p, i) => ({
    slotId: `aura-${i + 1}`,
    kind: "aura",
    defaultPolarity: normalizeSlotPolarity(p),
  }));
  slots.push({
    slotId: "exilus",
    kind: "exilus",
    defaultPolarity: normalizeSlotPolarity(warframe.polarities.exilus),
  });
  for (let i = 0; i < NORMAL_SLOT_COUNT; i++) {
    slots.push({
      slotId: `mod-${i + 1}`,
      kind: "normal",
      defaultPolarity: normalizeSlotPolarity(warframe.polarities.normal[i]),
    });
  }
  return slots;
}
