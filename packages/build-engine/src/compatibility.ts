import type { Mod, Warframe } from "@cephalon-forge/shared";
import type { SlotKind } from "./slots";

export type CompatibilityProblem =
  | { code: "CONCLAVE_ONLY"; message: string }
  | { code: "INCOMPATIBLE_SLOT"; message: string }
  | { code: "WRONG_WARFRAME"; message: string }
  | { code: "UNRESOLVED_TARGET"; message: string };

/** Whether this mod may go in this kind of slot on this Warframe. Null means it fits. */
export function slotCompatibility(
  mod: Mod,
  slotKind: SlotKind,
  warframe: Warframe,
): CompatibilityProblem | null {
  if (mod.sourceVariant === "pvp") {
    return { code: "CONCLAVE_ONLY", message: `${mod.name} is a Conclave (PvP) mod.` };
  }

  const c = mod.compatibility;
  if (c.kind === "unresolved") {
    return {
      code: "UNRESOLVED_TARGET",
      message: `${mod.name} targets "${c.sourceTarget}", not a Warframe.`,
    };
  }
  if (c.kind === "warframe-specific" && !c.warframeIds.includes(warframe.id)) {
    return { code: "WRONG_WARFRAME", message: `${mod.name} only works on specific Warframes.` };
  }

  const isAura = c.kind === "aura";
  if (slotKind === "aura" && !isAura) {
    return { code: "INCOMPATIBLE_SLOT", message: `${mod.name} isn't an aura mod.` };
  }
  if (slotKind !== "aura" && isAura) {
    return {
      code: "INCOMPATIBLE_SLOT",
      message: `${mod.name} is an aura mod; it goes in the aura slot.`,
    };
  }
  if (slotKind === "exilus" && !mod.sourceFlags.isUtility) {
    return { code: "INCOMPATIBLE_SLOT", message: `${mod.name} isn't Exilus-compatible.` };
  }
  return null;
}

/** Mods a player could put in a slot: compatible and not a hidden source copy. */
export function isPickable(mod: Mod, slotKind: SlotKind, warframe: Warframe): boolean {
  return slotCompatibility(mod, slotKind, warframe) === null;
}
