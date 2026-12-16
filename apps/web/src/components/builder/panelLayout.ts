"use client";

import { useSyncExternalStore } from "react";

/*
 * Which column each builder panel sits in, and in what order. The player arranges them;
 * the choice is kept in this browser only, for every Warframe.
 */

export const PANEL_IDS = [
  "capacity",
  "forma",
  "slot",
  "stats",
  "question",
  "score",
  "issues",
  "coverage",
] as const;
export type PanelId = (typeof PANEL_IDS)[number];

export const PANEL_NAMES: Record<PanelId, string> = {
  capacity: "Capacity",
  forma: "Forma needed",
  slot: "Selected slot",
  stats: "Stats",
  question: "Ask about this build",
  score: "Goal score",
  issues: "Validation",
  coverage: "What's calculated",
};

export const COLUMNS = ["left", "middle", "right"] as const;
export type Column = (typeof COLUMNS)[number];
export type PanelLayout = Record<Column, PanelId[]>;

export const DEFAULT_LAYOUT: PanelLayout = {
  left: ["capacity", "forma"],
  middle: [],
  right: ["slot", "stats", "question", "score", "issues", "coverage"],
};

const KEY = "cephalon-forge:panel-layout";
const listeners = new Set<() => void>();
let current: PanelLayout | null = null;
let arranging = false;

/** Keeps known panels once each, and puts any new ones where they go by default. */
export function normalizeLayout(value: unknown): PanelLayout {
  const seen = new Set<PanelId>();
  const layout: PanelLayout = { left: [], middle: [], right: [] };
  const known = new Set<string>(PANEL_IDS);
  if (value && typeof value === "object") {
    for (const column of COLUMNS) {
      const ids = (value as Record<string, unknown>)[column];
      if (!Array.isArray(ids)) continue;
      for (const id of ids) {
        if (typeof id !== "string" || !known.has(id) || seen.has(id as PanelId)) continue;
        seen.add(id as PanelId);
        layout[column].push(id as PanelId);
      }
    }
  }
  for (const column of COLUMNS) {
    for (const id of DEFAULT_LAYOUT[column]) {
      if (!seen.has(id)) layout[column].push(id);
    }
  }
  return layout;
}

function read(): PanelLayout {
  if (current) return current;
  try {
    current = normalizeLayout(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    current = DEFAULT_LAYOUT;
  }
  return current;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function write(next: PanelLayout) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: the layout still holds until the page is closed.
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePanelLayout(): PanelLayout {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_LAYOUT);
}

export function useArranging(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => arranging,
    () => false,
  );
}

export function setArranging(on: boolean) {
  arranging = on;
  emit();
}

export function resetLayout() {
  write(DEFAULT_LAYOUT);
}

/** Where a panel is now. */
export function findPanel(layout: PanelLayout, id: PanelId): { column: Column; index: number } {
  for (const column of COLUMNS) {
    const index = layout[column].indexOf(id);
    if (index >= 0) return { column, index };
  }
  return { column: "right", index: 0 };
}

/** Puts a panel in a column before the panel at `index` (or at the end). */
export function placePanel(
  layout: PanelLayout,
  id: PanelId,
  column: Column,
  index: number,
): PanelLayout {
  const from = findPanel(layout, id);
  const next: PanelLayout = {
    left: [...layout.left],
    middle: [...layout.middle],
    right: [...layout.right],
  };
  next[from.column].splice(from.index, 1);
  // Taking it out first moves the later ones up by one.
  const at = from.column === column && from.index < index ? index - 1 : index;
  next[column].splice(Math.max(0, Math.min(at, next[column].length)), 0, id);
  return next;
}

export function movePanel(id: PanelId, column: Column, index: number) {
  write(placePanel(read(), id, column, index));
}
