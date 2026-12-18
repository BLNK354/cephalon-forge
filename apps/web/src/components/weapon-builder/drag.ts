import {
  isWeaponModPickable,
  modFamily,
  type WeaponCalculationResult,
} from "@cephalon-forge/build-engine";
import type { Weapon, WeaponMod } from "@cephalon-forge/shared";
import type { DragItem } from "@/components/builder/drag";

/** Whether dropping `item` on a weapon slot would do something the game allows. */
export function canDropOnWeapon(
  item: DragItem,
  slotId: string,
  ctx: {
    result: WeaponCalculationResult;
    modById: ReadonlyMap<string, WeaponMod>;
    weapon: Weapon;
  },
): boolean {
  const { result, modById, weapon } = ctx;
  if (item.type === "arcane") return result.arcanes.some((s) => s.slotId === slotId);
  if (item.type !== "mod") return false;
  const slot = result.slots.find((s) => s.slotId === slotId);
  const mod = modById.get(item.id);
  if (!slot || !mod || !isWeaponModPickable(mod, slot.kind, weapon)) return false;
  if (item.from) {
    // A swap: what's here now has to fit where the dragged mod came from.
    const origin = result.slots.find((s) => s.slotId === item.from);
    const displaced = slot.modId ? modById.get(slot.modId) : undefined;
    return !origin || !displaced || isWeaponModPickable(displaced, origin.kind, weapon);
  }
  return !result.slots.some((s) => {
    const other = s.modId && s.slotId !== slotId ? modById.get(s.modId) : undefined;
    return (
      other &&
      (modFamily(other) === modFamily(mod) ||
        other.incompatibleModIds.includes(mod.id) ||
        mod.incompatibleModIds.includes(other.id))
    );
  });
}
