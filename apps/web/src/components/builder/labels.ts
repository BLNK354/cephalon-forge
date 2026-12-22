import type { SlotRelation } from "@cephalon-forge/build-engine";
import type { ShardColor } from "@cephalon-forge/shared";

export function polarityLabel(polarity: string | null): string {
  if (!polarity) return "No polarity";
  if (polarity === "universal") return "Universal";
  return polarity.charAt(0).toUpperCase() + polarity.slice(1);
}

/** Short tag shown on a polarity chip. */
export function polarityShort(polarity: string | null): string {
  if (!polarity) return "—";
  if (polarity === "universal") return "ANY";
  return polarity.slice(0, 3).toUpperCase();
}

export function slotLabel(slotId: string): string {
  if (slotId === "exilus") return "Exilus";
  if (slotId === "stance") return "Stance";
  if (slotId === "arcane-modular") return "Kitgun or Zaw arcane";
  const [kind, n] = slotId.split("-");
  if (kind === "aura") return n === "1" ? "Aura" : `Aura ${n}`;
  if (kind === "arcane") return `Arcane ${n}`;
  if (kind === "shard") return `Shard ${n}`;
  return `Mod ${n}`;
}

export const SHARD_STYLE: Record<ShardColor, { label: string; gem: string; text: string }> = {
  crimson: { label: "Crimson", gem: "bg-rose-500", text: "text-rose-300" },
  amber: { label: "Amber", gem: "bg-yellow-400", text: "text-yellow-200" },
  azure: { label: "Azure", gem: "bg-blue-500", text: "text-blue-300" },
  topaz: { label: "Topaz", gem: "bg-orange-500", text: "text-orange-300" },
  violet: { label: "Violet", gem: "bg-violet-500", text: "text-violet-300" },
  emerald: { label: "Emerald", gem: "bg-emerald-500", text: "text-emerald-300" },
};

export const RELATION_TEXT: Record<SlotRelation, string> = {
  none: "No slot polarity",
  match: "Matching polarity",
  mismatch: "Mismatched polarity",
  universal: "Universal slot",
  special: "Special mod polarity",
};

export const RELATION_COLOR: Record<SlotRelation, string> = {
  none: "text-slate-300",
  match: "text-emerald-300",
  mismatch: "text-amber-300",
  universal: "text-emerald-300",
  special: "text-sky-300",
};
