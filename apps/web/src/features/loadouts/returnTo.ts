import { LOADOUT_SLOTS, type LoadoutSlot } from "@cephalon-forge/shared";

/** A builder opened from a loadout slot, to go back to once the build is saved. */
export interface LoadoutReturn {
  loadoutId: string;
  slot: LoadoutSlot;
}

const ID = /^[A-Za-z0-9_-]{1,128}$/;

export function isLoadoutSlot(value: string | null): value is LoadoutSlot {
  return (LOADOUT_SLOTS as readonly string[]).includes(value ?? "");
}

/** The loadout slot a builder page was opened from, if any. */
export function loadoutReturn(params: URLSearchParams): LoadoutReturn | null {
  const loadoutId = params.get("loadout");
  const slot = params.get("slot");
  if (!loadoutId || !ID.test(loadoutId) || !isLoadoutSlot(slot)) return null;
  return { loadoutId, slot };
}

/** A builder link that remembers the loadout slot it was opened from. */
export function withLoadoutReturn(href: string, from: LoadoutReturn | null): string {
  if (!from) return href;
  const join = href.includes("?") ? "&" : "?";
  return `${href}${join}loadout=${encodeURIComponent(from.loadoutId)}&slot=${from.slot}`;
}

/** The same, reading the loadout slot from the current page's address. */
export function keepLoadoutReturn(href: string, search: string): string {
  return withLoadoutReturn(href, loadoutReturn(new URLSearchParams(search)));
}

/** Back to the loadout; with a saved build, it goes in the slot. */
export function loadoutReturnHref(from: LoadoutReturn, buildId: string | null): string {
  const base = `/loadouts/${encodeURIComponent(from.loadoutId)}`;
  return buildId ? `${base}?slot=${from.slot}&build=${encodeURIComponent(buildId)}` : base;
}
