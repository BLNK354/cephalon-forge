"use client";

import { useSyncExternalStore } from "react";

/*
 * Mods the player says they don't have, so suggestions skip them. Kept in this browser
 * only, for every Warframe: it's a convenience, not an inventory.
 */

const KEY = "cephalon-forge:missing-mods";
const NONE: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
let current: ReadonlySet<string> | null = null;

function read(): ReadonlySet<string> {
  if (current) return current;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    current = new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : []);
  } catch {
    current = NONE;
  }
  return current;
}

function write(next: ReadonlySet<string>) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // Storage is full or blocked: the choice still holds until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMissingMods(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

export const markMissing = (modId: string) => write(new Set([...read(), modId]));
export const unmarkMissing = (modId: string) =>
  write(new Set([...read()].filter((id) => id !== modId)));
export const clearMissing = () => write(NONE);
