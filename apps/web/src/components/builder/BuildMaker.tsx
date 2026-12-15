"use client";

import { useId, useRef, useState } from "react";
import type { MadeBuild } from "@cephalon-forge/build-engine";
import type { BuildConfiguration, BuildGoal } from "@cephalon-forge/shared";
import { fieldClass } from "@/features/community/styles";
import { useBuildMaker, useEditor, useEditorCatalog, useEditorStore } from "./EditorContext";
import { useMissingMods } from "./missingMods";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const FORMA_CHOICES = [0, 1, 2, 3, 4, 5, 6, 8, 10];
const formaText = (n: number) => (n === 0 ? "No Forma" : `${n} Forma`);

function MadeBuildCard(props: { build: MadeBuild; number: number; onUse: () => void }) {
  const { build, number } = props;
  const { modById } = useEditorCatalog();
  const added = new Set(build.added);
  const mods = build.configuration.slots.filter((s) => s.modId);
  const kept = mods.filter((s) => !added.has(s.modId!)).length;

  return (
    <li className="py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-slate-100">Build {number}</span>
        <span className="shrink-0 font-mono text-slate-100">
          {build.score}
          <span className="text-xs text-slate-400"> / 100</span>
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {formaText(build.forma)} · leaves {build.capacityLeft} capacity
        {kept > 0 && ` · keeps ${kept} of your mods`}
      </p>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-300">
        {mods
          .filter((s) => added.has(s.modId!))
          .map((s) => (
            <li key={s.slotId}>{modById.get(s.modId!)?.name ?? s.modId}</li>
          ))}
      </ul>
      <button
        type="button"
        onClick={props.onUse}
        aria-label={`Use build ${number}`}
        className={`${buttonClass} mt-2 border-cyan-400/60 text-cyan-100 hover:border-cyan-300`}
      >
        Use this build
      </button>
    </li>
  );
}

/** Makes whole builds for the chosen goal, within a Forma limit. */
export function BuildMaker({ goal }: { goal: BuildGoal }) {
  const make = useBuildMaker();
  const store = useEditorStore();
  const missing = useMissingMods();
  const hasMods = useEditor((s) => s.configuration.slots.some((slot) => slot.modId));
  const [maxForma, setMaxForma] = useState(4);
  const [keepMods, setKeepMods] = useState(true);
  const [made, setMade] = useState<{ goal: BuildGoal; builds: MadeBuild[] } | null>(null);
  const [working, setWorking] = useState(false);
  const [undo, setUndo] = useState<{ number: number; before: BuildConfiguration } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const formaId = useId();
  const builds = made?.goal === goal ? made.builds : null;

  function run() {
    setWorking(true);
    setUndo(null);
    // Let "Making builds…" show before the work blocks the page for a moment.
    setTimeout(() => {
      setMade({
        goal,
        builds: make(goal, { maxForma, keepMods: keepMods && hasMods, exclude: missing }),
      });
      setWorking(false);
    }, 0);
  }

  function use(build: MadeBuild, number: number) {
    const before = store.getState().configuration;
    store.getState().applyConfiguration(build.configuration);
    setUndo({ number, before });
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="maker-heading" className="mt-4 border-t border-slate-800 pt-3">
      <h3
        id="maker-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Make a whole build
      </h3>
      <p className="mt-1 text-xs text-slate-400">
        Picks every mod for this goal at max rank. Your arcanes and shards stay.
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={formaId} className="block text-xs text-slate-400">
            Most Forma
          </label>
          <select
            id={formaId}
            value={maxForma}
            onChange={(e) => setMaxForma(Number(e.target.value))}
            className={fieldClass}
          >
            {FORMA_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        {hasMods && (
          <label className="flex min-h-10 items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={keepMods}
              onChange={(e) => setKeepMods(e.target.checked)}
              className="size-4 accent-cyan-400"
            />
            Keep the mods I&apos;ve equipped
          </label>
        )}
        <button
          type="button"
          onClick={run}
          disabled={working}
          className={`${buttonClass} border-cyan-400/60 text-cyan-100 hover:border-cyan-300 disabled:opacity-60`}
        >
          {working ? "Making builds…" : "Make builds"}
        </button>
      </div>
      <div role="status" className="mt-2 text-sm text-slate-300">
        {undo && (
          <p className="flex flex-wrap items-center justify-between gap-2">
            Your build now uses build {undo.number}.
            <button
              type="button"
              onClick={() => {
                store.getState().applyConfiguration(undo.before);
                setUndo(null);
              }}
              className={`${buttonClass} border-slate-700 text-slate-300 hover:border-slate-500`}
            >
              Undo
            </button>
          </p>
        )}
        {builds?.length === 0 && (
          <p>No build fits. Try allowing more Forma, or not keeping your mods.</p>
        )}
      </div>
      {builds && builds.length > 0 && (
        <>
          <ul className="divide-y divide-slate-800">
            {builds.map((b, i) => (
              <MadeBuildCard key={i} build={b} number={i + 1} onUse={() => use(b, i + 1)} />
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Using a build replaces your mods and Forma. Mods you marked as missing are left out.
            {builds.length === 1 &&
              builds[0]!.forma > 0 &&
              " With fewer Forma, it would score lower."}
          </p>
        </>
      )}
    </section>
  );
}
