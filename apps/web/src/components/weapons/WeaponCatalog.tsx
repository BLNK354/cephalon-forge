"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { WeaponSlot } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { SLOT_LABEL } from "./labels";

export interface WeaponSummary {
  id: string;
  name: string;
  slot: WeaponSlot;
  className: string;
  /** Robotic weapons, Hound weapons and beast claws. */
  companion: boolean;
  /** Kitguns and Zaws, built from parts. */
  modular: boolean;
}

type SlotFilter = "all" | WeaponSlot | "companion" | "modular";

const FILTERS: { value: SlotFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "primary", label: "Primary" },
  { value: "secondary", label: "Secondary" },
  { value: "melee", label: "Melee" },
  { value: "modular", label: "Kitgun & Zaw" },
  { value: "companion", label: "Companion" },
  { value: "arch-gun", label: "Arch-gun" },
  { value: "arch-melee", label: "Arch-melee" },
];

/** Companion weapons show only under their own filter, not as primaries or melee. */
function inSlot(w: WeaponSummary, slot: SlotFilter): boolean {
  if (slot === "all") return true;
  if (slot === "companion") return w.companion;
  if (slot === "modular") return w.modular;
  return !w.companion && w.slot === slot;
}

/** Search, slot and class filters over the weapon list. */
export function WeaponCatalog({ weapons }: { weapons: WeaponSummary[] }) {
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState<SlotFilter>("all");
  const [className, setClassName] = useState("");

  const classes = useMemo(
    () =>
      [...new Set(weapons.filter((w) => inSlot(w, slot)).map((w) => w.className))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [weapons, slot],
  );
  // A class from another slot no longer applies once the slot changes.
  const activeClass = classes.includes(className) ? className : "";

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return weapons.filter(
      (w) =>
        inSlot(w, slot) &&
        (!activeClass || w.className === activeClass) &&
        (!q || w.name.toLowerCase().includes(q) || w.className.toLowerCase().includes(q)),
    );
  }, [weapons, query, slot, activeClass]);

  const control =
    "rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-cyan-400 focus:outline-none";

  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <label htmlFor="weapon-search" className="block text-sm font-medium text-slate-300">
              Search weapons
            </label>
            <input
              id="weapon-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Soma, Nikana"
              className={`mt-1 w-full placeholder:text-slate-500 sm:w-72 ${control}`}
            />
          </div>
          <div>
            <label htmlFor="weapon-class" className="block text-sm font-medium text-slate-300">
              Class
            </label>
            <select
              id="weapon-class"
              value={activeClass}
              onChange={(e) => setClassName(e.target.value)}
              className={`mt-1 w-full sm:w-56 ${control}`}
            >
              <option value="">Every class</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div role="group" aria-label="Filter by slot" className="flex gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={slot === f.value}
              onClick={() => setSlot(f.value)}
              className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 aria-pressed:border-cyan-400 aria-pressed:bg-cyan-400/10 aria-pressed:text-cyan-200"
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-sm text-slate-400" role="status" aria-live="polite">
        {results.length} of {weapons.length} weapons
      </p>

      {results.length === 0 ? (
        <p className="mt-8 text-slate-400">No weapons match that search.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {results.map((w) => (
            <li key={w.id}>
              <Link
                href={`/weapons/${w.id}`}
                className="hud block h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                <span aria-hidden className="flex h-28 items-center justify-center p-3">
                  <GameArt
                    folder="weapons"
                    id={w.id}
                    className="max-h-full max-w-full object-contain"
                    fallback={
                      <span className="font-display text-4xl text-cyan-300/60">
                        {w.name.slice(0, 2).toUpperCase()}
                      </span>
                    }
                  />
                </span>
                <span className="block border-t border-slate-700/50 px-3 py-2">
                  <span className="block truncate font-display text-lg leading-tight font-semibold text-slate-100">
                    {w.name}
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {w.companion ? "Companion" : SLOT_LABEL[w.slot]} · {w.className}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
