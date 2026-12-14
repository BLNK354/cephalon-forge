"use client";

import { SHARD_COLORS, type ShardColor } from "@cephalon-forge/shared";
import type { ShardSlotResult } from "@cephalon-forge/build-engine";
import { useEditor, useEditorCatalog } from "./EditorContext";
import { PanelFrame, RemoveButton } from "./PanelParts";
import { SHARD_STYLE } from "./labels";
import { WhyPanel } from "./WhyPanel";

/** Controls for the selected Archon Shard slot: color, Tauforged, then one effect. */
export function ShardPanel({ slot }: { slot: ShardSlotResult }) {
  const socketShard = useEditor((s) => s.socketShard);
  const { shards, shardById } = useEditorCatalog();
  const socketed = slot.shardId ? shardById.get(slot.shardId) : undefined;
  // What's being browsed. Nothing changes in the build until an effect is picked.
  const draftId = useEditor((s) =>
    s.shardDraft?.slotId === slot.slotId ? s.shardDraft.shardId : null,
  );
  const draftShard = useEditor((s) => s.draftShard);
  const shard = (draftId ? shardById.get(draftId) : undefined) ?? socketed;
  const color = shard?.color;
  const tauforged = shard?.tauforged ?? false;

  function browse(nextColor: ShardColor, nextTauforged: boolean) {
    const next = shards.find((s) => s.color === nextColor && s.tauforged === nextTauforged);
    if (next) draftShard(slot.slotId, next.id);
  }

  function toggleTauforged(next: boolean) {
    if (!color) return;
    // Upgrading the shard already in the slot keeps its effect.
    if (!socketed || !slot.effectId || socketed.color !== color) return browse(color, next);
    const other = shards.find((s) => s.color === color && s.tauforged === next);
    if (other) socketShard(slot.slotId, { shardId: other.id, effectId: slot.effectId });
  }

  return (
    <PanelFrame slotId={slot.slotId}>
      {socketed && (
        <div className="space-y-3">
          <div>
            <p className={`font-medium ${SHARD_STYLE[socketed.color].text}`}>{socketed.name}</p>
            <p className="mt-1 text-sm text-slate-300">
              {socketed.effects.find((e) => e.id === slot.effectId)?.text ?? "No effect chosen"}
            </p>
          </div>
          <RemoveButton onClick={() => socketShard(slot.slotId, null)}>Remove shard</RemoveButton>
          <WhyPanel slotId={slot.slotId} kind="shard" />
        </div>
      )}

      <fieldset>
        <legend className="text-sm font-medium text-slate-300">Color</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {SHARD_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === color}
              onClick={() => browse(c, tauforged)}
              className={`flex min-h-10 items-center gap-2 rounded-md border px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300 ${c === color ? "border-cyan-400 bg-cyan-400/5 text-slate-100" : "border-slate-800 text-slate-300 hover:border-slate-600"}`}
            >
              <span aria-hidden className={`h-2.5 w-2.5 rotate-45 ${SHARD_STYLE[c].gem}`} />
              {SHARD_STYLE[c].label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-200">
        <input
          type="checkbox"
          checked={tauforged}
          disabled={!shard}
          onChange={(e) => toggleTauforged(e.target.checked)}
          className="h-4 w-4 accent-cyan-400"
        />
        Tauforged (stronger effects)
      </label>

      {shard && (
        <div>
          <h3 className="text-sm font-medium text-slate-300">Choose an effect</h3>
          <ul className="mt-2 space-y-1">
            {shard.effects.map((e) => {
              const active = socketed?.id === shard.id && slot.effectId === e.id;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => socketShard(slot.slotId, { shardId: shard.id, effectId: e.id })}
                    className={`min-h-10 w-full rounded-md border px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-cyan-300 ${active ? "border-cyan-400 bg-cyan-400/5 text-slate-100" : "border-slate-800 text-slate-300 hover:border-cyan-400/60"}`}
                  >
                    {e.text}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </PanelFrame>
  );
}
