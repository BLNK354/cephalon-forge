"use client";

import type { ArcaneSlotResult } from "@cephalon-forge/build-engine";
import { useEditor, useEditorCatalog } from "./EditorContext";
import { EmptyHint, PanelFrame, RankControl, RemoveButton } from "./PanelParts";
import { WhyPanel } from "./WhyPanel";

/** Details and controls for the selected arcane slot. */
export function ArcanePanel({ slot }: { slot: ArcaneSlotResult }) {
  const equipArcane = useEditor((s) => s.equipArcane);
  const { arcaneById } = useEditorCatalog();
  const arcane = slot.arcaneId ? arcaneById.get(slot.arcaneId) : undefined;

  return (
    <PanelFrame slotId={slot.slotId}>
      {arcane ? (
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
          <WhyPanel slotId={slot.slotId} kind="arcane" />
        </div>
      ) : (
        <EmptyHint>Choose an arcane from the collection, or drag one here.</EmptyHint>
      )}
    </PanelFrame>
  );
}
