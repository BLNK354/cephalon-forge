"use client";

import { useEffect } from "react";
import { GameArt } from "@/components/game/GameArt";
import type { FormaToken } from "@/stores/buildEditor";
import { useDragItem } from "./DragLayer";
import { useCalculation, useEditor } from "./EditorContext";

const TOKENS: { id: FormaToken; name: string; hint: string }[] = [
  { id: "forma", name: "Forma", hint: "Adds a polarity you choose" },
  { id: "umbra-forma", name: "Umbra Forma", hint: "Adds an Umbra polarity (mod slots only)" },
  { id: "omni-forma", name: "Omni Forma", hint: "Adds a Universal polarity" },
];

function FormaButton({ token, used }: { token: (typeof TOKENS)[number]; used: number }) {
  const held = useEditor((s) => s.heldForma === token.id);
  const holdForma = useEditor((s) => s.holdForma);
  const { dragRef, handlers, isDragging } = useDragItem(token.id, { type: "forma", id: token.id });
  return (
    <button
      ref={dragRef}
      {...handlers}
      type="button"
      aria-pressed={held}
      title={token.hint}
      onClick={() => holdForma(held ? null : token.id)}
      className={`forma-token ${isDragging ? "opacity-40" : ""}`}
    >
      <GameArt
        folder="items"
        id={token.id}
        eager
        className="h-12 w-12 object-contain"
        fallback={<span className="m-2 h-8 w-8 rotate-45 border-2 border-amber-200" />}
      />
      <span className="text-xs leading-tight">
        <span className="block text-slate-200">{token.name}</span>
        <span className="font-mono text-amber-200">× {used}</span>
      </span>
    </button>
  );
}

/** Forma to drag onto mod slots (or click, then click a slot), and how many the build needs. */
export function FormaDock() {
  const { forma } = useCalculation();
  const held = useEditor((s) => s.heldForma);
  const holdForma = useEditor((s) => s.holdForma);

  useEffect(() => {
    if (!held) return;
    const cancel = (e: KeyboardEvent) => e.key === "Escape" && holdForma(null);
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [held, holdForma]);

  return (
    <section aria-labelledby="forma-heading" className="hud p-3">
      <div className="flex items-baseline gap-2">
        <h2 id="forma-heading" className="hud-title">
          Forma needed
        </h2>
        <p className="font-mono text-lg text-slate-100">{forma.total}</p>
        <p className="ml-auto text-right text-xs text-slate-400" role="status">
          {held ? "Now choose a mod slot. Esc cancels." : "Drag onto a mod slot"}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {TOKENS.map((t) => (
          <FormaButton key={t.id} token={t} used={forma[t.id]} />
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-400">
        Minimum count, assuming polarities are moved between slots with the free Swap Polarities
        action.
      </p>
    </section>
  );
}
