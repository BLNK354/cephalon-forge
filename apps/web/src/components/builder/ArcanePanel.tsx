"use client";

import { useMemo, useState } from "react";
import type { ArcaneSlotResult } from "@cephalon-forge/build-engine";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { PanelFrame, RankControl, RemoveButton } from "./PanelParts";

/** Controls for the selected arcane slot. */
export function ArcanePanel({ slot }: { slot: ArcaneSlotResult }) {
  const [query, setQuery] = useState("");
  const equipArcane = useEditor((s) => s.equipArcane);
  const { arcanes, arcaneById } = useEditorCatalog();
  const result = useCalculation();
  const arcane = slot.arcaneId ? arcaneById.get(slot.arcaneId) : undefined;
  const elsewhere = new Set(
    result.arcanes.filter((s) => s.slotId !== slot.slotId).map((s) => s.arcaneId),
  );

  // Search the effect text too: "Ability Strength" is often what people look for.
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return arcanes.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.rankDescriptions.at(-1)!.some((t) => t.toLowerCase().includes(q)),
    );
  }, [arcanes, query]);

  return (
    <PanelFrame slotId={slot.slotId}>
      {arcane && (
        <div className="space-y-4">
          <div>
            <p className="font-medium text-slate-100">{arcane.name}</p>
            <p className="text-xs text-slate-400">{arcane.rarity}</p>
            <ul className="mt-2 space-y-1 text-sm whitespace-pre-line text-slate-300">
              {arcane.rankDescriptions[slot.rank]?.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <RankControl
            rank={slot.rank}
            maxRank={arcane.maxRank}
            onChange={(rank) => equipArcane(slot.slotId, arcane.id, rank)}
          />
          <RemoveButton onClick={() => equipArcane(slot.slotId, null)}>Remove arcane</RemoveButton>
        </div>
      )}

      <div>
        <label htmlFor="arcane-search" className="block text-sm font-medium text-slate-300">
          {arcane ? "Change arcane" : "Add an arcane"}
        </label>
        <input
          id="arcane-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or effect"
          className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        <p className="mt-2 text-xs text-slate-500" role="status" aria-live="polite">
          {candidates.length} arcane{candidates.length === 1 ? "" : "s"} · effects shown at max rank
        </p>
        <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto pr-1">
          {candidates.map((a) => {
            const used = elsewhere.has(a.id);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  disabled={used}
                  onClick={() => equipArcane(slot.slotId, a.id, a.maxRank)}
                  className="w-full rounded-md border border-slate-800 px-3 py-2 text-left hover:border-cyan-400/60 focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-800"
                >
                  <span className="block truncate text-sm text-slate-100">{a.name}</span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                    {used ? "Already in the other slot" : a.rankDescriptions.at(-1)![0]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </PanelFrame>
  );
}
