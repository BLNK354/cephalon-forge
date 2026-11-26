"use client";

import { useMemo, useState } from "react";
import {
  auraBonus,
  isPickable,
  modDrain,
  modFamily,
  type SlotResult,
} from "@cephalon-forge/build-engine";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { polarityLabel, RELATION_COLOR } from "./labels";

/** Searchable list of mods that fit the selected slot, with their max-rank cost there. */
export function ModPicker({ slot }: { slot: SlotResult }) {
  const [query, setQuery] = useState("");
  const warframe = useEditor((s) => s.warframe);
  const equip = useEditor((s) => s.equip);
  const { mods, modById } = useEditorCatalog();
  const result = useCalculation();

  const equippedFamilies = useMemo(() => {
    const families = new Map<string, string>();
    for (const s of result.slots) {
      if (!s.modId || s.slotId === slot.slotId) continue;
      const m = modById.get(s.modId);
      if (m) families.set(modFamily(m), s.slotId);
    }
    return families;
  }, [result.slots, slot.slotId, modById]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mods
      .filter((m) => isPickable(m, slot.kind, warframe))
      .filter((m) => !q || m.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [mods, query, slot.kind, warframe]);

  return (
    <div>
      <label htmlFor="mod-search" className="block text-sm font-medium text-slate-300">
        Add a mod
      </label>
      <input
        id="mod-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search mods"
        className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
      />
      <p className="mt-2 text-xs text-slate-500" role="status" aria-live="polite">
        {candidates.length} compatible mod{candidates.length === 1 ? "" : "s"} · cost shown at max
        rank in this slot
      </p>
      <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto pr-1">
        {candidates.map((m) => {
          const cost =
            slot.kind === "aura"
              ? auraBonus(m, m.maxRank, slot.polarity)
              : modDrain(m, m.maxRank, slot.polarity);
          const blockedBy = equippedFamilies.get(modFamily(m));
          const topRank = m.rankDescriptions?.at(-1)?.join(" · ");
          return (
            <li key={m.id}>
              <button
                type="button"
                disabled={Boolean(blockedBy)}
                onClick={() => equip(slot.slotId, m.id, m.maxRank)}
                className="w-full rounded-md border border-slate-800 px-3 py-2 text-left hover:border-cyan-400/60 focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-800"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-slate-100">{m.name}</span>
                  <span className={`shrink-0 font-mono text-xs ${RELATION_COLOR[cost.relation]}`}>
                    {cost.drain < 0 ? `+${-cost.drain}` : cost.drain}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {blockedBy
                    ? "Already equipped (or a variant of it)"
                    : `${polarityLabel(m.polarity)}${topRank ? ` · ${topRank}` : ""}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
