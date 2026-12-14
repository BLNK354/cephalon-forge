"use client";

import { useRef, useState } from "react";
import type { ModSuggestion } from "@cephalon-forge/build-engine";
import type { BuildGoal } from "@cephalon-forge/shared";
import { useCalculation, useEditor, useEditorCatalog, useSuggestions } from "./EditorContext";
import { slotLabel } from "./labels";
import { clearMissing, markMissing, useMissingMods } from "./missingMods";
import { changeText } from "./statText";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const SHOWN = 3;
const points = (n: number) => `${n} point${n === 1 ? "" : "s"}`;

function SuggestionCard(props: {
  suggestion: ModSuggestion;
  onEquip: () => void;
  onMissing: () => void;
}) {
  const { suggestion: s } = props;
  const { modById } = useEditorCatalog();
  const name = modById.get(s.modId)?.name ?? s.modId;
  const replaced = s.replacesId && (modById.get(s.replacesId)?.name ?? s.replacesId);
  const place = {
    add: `Goes in ${slotLabel(s.slotId)}`,
    swap: `Replaces ${replaced} in ${slotLabel(s.slotId)}`,
    rank: `Rank it up to ${s.rank}`,
  }[s.kind];

  return (
    <li className="py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-slate-100">{name}</span>
        <span className="shrink-0 font-mono text-emerald-300">+{points(s.gain)}</span>
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-3 text-xs">
        {s.stats.map((stat) => (
          <li
            key={stat.statId}
            className={
              stat.higher === "b"
                ? "text-emerald-300"
                : stat.higher === "a"
                  ? "text-rose-300"
                  : "text-slate-300"
            }
          >
            {changeText(stat.change)} {stat.label}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-slate-400">
        {place} · leaves {s.capacityLeft} capacity
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={props.onEquip}
          aria-label={s.kind === "rank" ? `Rank up ${name}` : `Equip ${name}`}
          className={`${buttonClass} border-cyan-400/60 text-cyan-100 hover:border-cyan-300`}
        >
          {s.kind === "rank" ? "Rank up" : "Equip"}
        </button>
        {s.kind !== "rank" && (
          <button
            type="button"
            onClick={props.onMissing}
            aria-label={`I don't have ${name}`}
            className={`${buttonClass} border-slate-700 text-slate-300 hover:border-slate-500`}
          >
            Don&apos;t have it
          </button>
        )}
      </div>
    </li>
  );
}

/** Mods that would raise the build's score for a goal, each one click away. */
export function Suggestions({ goal }: { goal: BuildGoal }) {
  const missing = useMissingMods();
  const { suggestions, tooExpensive } = useSuggestions(goal, missing);
  const { valid, slots } = useCalculation();
  const equip = useEditor((s) => s.equip);
  const { modById } = useEditorCatalog();
  const heading = useRef<HTMLHeadingElement>(null);
  const [done, setDone] = useState("");
  const [showAll, setShowAll] = useState(false);
  const name = (id: string) => modById.get(id)?.name ?? id;
  const noAura = slots.some((s) => s.kind === "aura" && !s.modId);

  /** The button that was pressed goes away, so keyboard users continue from the heading. */
  function finish(message: string) {
    setDone(message);
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="suggestions-heading" className="mt-4 border-y border-slate-800 py-3">
      <h3
        id="suggestions-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Suggested mods
      </h3>
      <p role="status" className="sr-only">
        {done}
      </p>
      {!valid ? (
        <p className="mt-1 text-sm text-slate-300">
          Fix this build&apos;s problems first. Then you&apos;ll see suggestions here.
        </p>
      ) : (
        <>
          {suggestions.length > 0 ? (
            <ul className="divide-y divide-slate-800">
              {suggestions.slice(0, showAll ? undefined : SHOWN).map((s) => (
                <SuggestionCard
                  key={s.modId}
                  suggestion={s}
                  onEquip={() => {
                    equip(s.slotId, s.modId, s.rank);
                    finish(`${name(s.modId)} is in ${slotLabel(s.slotId)} at rank ${s.rank}.`);
                  }}
                  onMissing={() => {
                    markMissing(s.modId);
                    finish(`${name(s.modId)} won't be suggested.`);
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-300">
              No single mod raises this score with the capacity you have.
            </p>
          )}
          {suggestions.length > SHOWN && (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
              className="min-h-10 text-sm text-cyan-300 hover:underline focus-visible:outline-2 focus-visible:outline-cyan-300"
            >
              {showAll ? "Show fewer" : `Show ${suggestions.length - SHOWN} more`}
            </button>
          )}
          {tooExpensive && (
            <p className="mt-2 text-sm text-amber-200">
              {name(tooExpensive.modId)} would add {points(tooExpensive.gain)}, but needs{" "}
              {tooExpensive.missing} more capacity. Forma on its slot can make it cheaper.
            </p>
          )}
          {noAura && (
            <p className="mt-2 text-xs text-slate-300">
              Your aura slot is empty. An aura gives you more capacity for mods.
            </p>
          )}
        </>
      )}
      {missing.size > 0 && (
        <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          {missing.size} mod{missing.size === 1 ? "" : "s"} you don&apos;t have{" "}
          {missing.size === 1 ? "is" : "are"} left out.
          <button
            type="button"
            onClick={() => {
              clearMissing();
              finish("All mods can be suggested again.");
            }}
            className={`${buttonClass} border-slate-700 text-slate-300 hover:border-slate-500`}
          >
            Suggest them again
          </button>
        </p>
      )}
      <p className="mt-2 text-xs text-slate-400">
        Based on this goal&apos;s score alone, at max rank. The score can&apos;t see every effect,
        so mods like Adaptation and augments are never suggested or replaced.
      </p>
    </section>
  );
}
