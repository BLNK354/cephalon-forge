import type { SlotRelation } from "@cephalon-forge/build-engine";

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
  const [kind, n] = slotId.split("-");
  if (kind === "aura") return n === "1" ? "Aura" : `Aura ${n}`;
  return `Mod ${n}`;
}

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
