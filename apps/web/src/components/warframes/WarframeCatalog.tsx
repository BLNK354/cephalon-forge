"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { WarframeVariant } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { tiltHandlers } from "@/components/game/tilt";
import { FrameCarousel } from "./FrameCarousel";
import { VARIANT_LABEL } from "./labels";

export interface WarframeSummary {
  id: string;
  name: string;
  familyName: string;
  variant: WarframeVariant;
  abilityNames: string[];
}

type VariantFilter = "all" | WarframeVariant;

const FILTERS: { value: VariantFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "normal", label: "Standard" },
  { value: "prime", label: "Prime" },
  { value: "umbra", label: "Umbra" },
];

/** Search + variant filter over the (small, static) Warframe list. */
export function WarframeCatalog({
  warframes,
  hrefBase = "/warframes",
  carousel = false,
}: {
  warframes: WarframeSummary[];
  /** Where each card links: the detail page by default, or the builder. */
  hrefBase?: string;
  /** Show the results as a 3D ring above the list too. */
  carousel?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [variant, setVariant] = useState<VariantFilter>("all");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return warframes.filter((w) => {
      if (variant !== "all" && w.variant !== variant) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) || w.abilityNames.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [warframes, query, variant]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex-1">
          <label htmlFor="warframe-search" className="block text-sm font-medium text-slate-300">
            Search Warframes or abilities
          </label>
          <input
            id="warframe-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Saryn, Miasma"
            className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none sm:max-w-sm"
          />
        </div>
        <div role="group" aria-label="Filter by variant" className="flex gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={variant === f.value}
              onClick={() => setVariant(f.value)}
              className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 aria-pressed:border-cyan-400 aria-pressed:bg-cyan-400/10 aria-pressed:text-cyan-200"
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-sm text-slate-400" role="status" aria-live="polite">
        {results.length} of {warframes.length} Warframes
      </p>

      {carousel && (
        // Keyed by the filters, so a new search starts at its first result.
        <FrameCarousel key={`${query}|${variant}`} warframes={results} hrefBase={hrefBase} />
      )}

      {results.length === 0 ? (
        <p className="mt-8 text-slate-400">No Warframes match that search.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {results.map((w) => (
            <li key={w.id} className="frame-card" {...tiltHandlers}>
              <Link
                href={`${hrefBase}/${w.id}`}
                className="tilt hud block h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                <span aria-hidden className="block h-40 overflow-hidden">
                  <GameArt
                    folder="warframes"
                    id={w.id}
                    className="frame-card-art h-full w-full object-contain object-bottom"
                    fallback={
                      <span className="flex h-full items-center justify-center font-display text-5xl text-cyan-300/60">
                        {w.familyName.slice(0, 2).toUpperCase()}
                      </span>
                    }
                  />
                </span>
                <span className="block border-t border-slate-700/50 px-3 py-2">
                  <span className="block truncate font-display text-lg leading-tight font-semibold text-slate-100">
                    {w.name}
                  </span>
                  <span className="block text-xs text-slate-400">{VARIANT_LABEL[w.variant]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
