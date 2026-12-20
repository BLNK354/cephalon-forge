"use client";

import { useId, useRef, useState } from "react";
import {
  COMPANION_GOALS,
  COMPANION_PICKS,
  type CompanionBuildGoal,
  type CompanionScorePart,
  type MadeCompanionBuild,
} from "@cephalon-forge/build-engine";
import type { BuildConfiguration, CompanionPartKind } from "@cephalon-forge/shared";
import { fieldClass } from "@/features/community/styles";
import {
  useCompanionBuildMaker,
  useCompanionCatalog,
  useCompanionEditor,
  useCompanionEditorStore,
  useCompanionScores,
} from "./CompanionEditorContext";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const FORMA_CHOICES = [0, 1, 2, 3, 4, 5, 6];
const formaText = (n: number) => (n === 0 ? "No Forma" : `${n} Forma`);

function amountText(part: CompanionScorePart, n: number) {
  if (part.measure === "toughness") return `${n.toFixed(1)}× the bare companion`;
  return `${Math.round(n)} points of picks`;
}

function PartRow({ part }: { part: CompanionScorePart }) {
  return (
    <li className="py-2 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-300">{part.label}</span>
        <span className="shrink-0 font-mono text-slate-100">
          {part.points}
          <span className="text-xs text-slate-400"> / {part.maxPoints}</span>
        </span>
      </div>
      <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-cyan-300"
          style={{ width: `${(part.points / part.maxPoints) * 100}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {part.measure === "toughness"
          ? `Effective health ${amountText(part, part.amount)} now, all points at ${part.target}×`
          : `${amountText(part, part.amount)} now, all points at ${part.target}`}
      </p>
    </li>
  );
}

function MadeBuildCard(props: {
  build: MadeCompanionBuild;
  number: number;
  goal: CompanionBuildGoal;
  onUse: () => void;
}) {
  const { build, number } = props;
  const { modById, parts } = useCompanionCatalog();
  const why = new Map(COMPANION_PICKS[props.goal].map((p) => [p.id, p.why]));
  const added = new Set(build.added);
  const mods = build.configuration.slots.filter((s) => s.modId);
  const kept = mods.filter((s) => !added.has(s.modId!)).length;
  const partName = (id: string | undefined) => parts.find((p) => p.id === id)?.name ?? id;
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
      {build.changedParts.length > 0 && (
        <p className="mt-1 text-xs text-slate-300">
          <span className="text-slate-400">Parts: </span>
          {(build.changedParts as CompanionPartKind[])
            .map((k) => partName(build.configuration.modular?.[k]))
            .join(", ")}
        </p>
      )}
      <ul className="mt-1 space-y-0.5 text-xs text-slate-300">
        {mods
          .filter((s) => added.has(s.modId!))
          .map((s) => (
            <li key={s.slotId}>
              {modById.get(s.modId!)?.name ?? s.modId}
              {why.get(s.modId!) && <span className="text-slate-400"> · {why.get(s.modId!)}</span>}
            </li>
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

/** Makes whole companion builds for the chosen goal, within a Forma limit. */
function CompanionBuildMaker({ goal }: { goal: CompanionBuildGoal }) {
  const make = useCompanionBuildMaker();
  const store = useCompanionEditorStore();
  const companion = useCompanionEditor((s) => s.companion);
  const hasMods = useCompanionEditor((s) => s.configuration.slots.some((slot) => slot.modId));
  const reactor = useCompanionEditor((s) => s.configuration.orokinReactor);
  const gilded = useCompanionEditor((s) => s.configuration.modular?.gilded !== false);
  const modular = Boolean(companion.modular);
  const [maxForma, setMaxForma] = useState(4);
  const [keepMods, setKeepMods] = useState(true);
  const [chooseParts, setChooseParts] = useState(true);
  const [working, setWorking] = useState(false);
  const [made, setMade] = useState<{
    goal: CompanionBuildGoal;
    builds: MadeCompanionBuild[];
  } | null>(null);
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
        builds: make(goal, {
          maxForma,
          keepMods: keepMods && hasMods,
          chooseParts: modular && chooseParts,
        }),
      });
      setWorking(false);
    }, 0);
  }

  function use(build: MadeCompanionBuild, number: number) {
    const before = store.getState().configuration;
    store.getState().applyConfiguration(build.configuration);
    setUndo({ number, before });
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section
      aria-labelledby="companion-maker-heading"
      className="mt-4 border-t border-slate-800 pt-3"
    >
      <h3
        id="companion-maker-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Make a whole build
      </h3>
      <p className="mt-1 text-xs text-slate-400">
        Picks every mod for this goal at max rank, and puts the precepts that matter most first.
        {modular && !gilded && " Gild it first to allow Forma."}
        {!reactor && " Turn on the Orokin Reactor first for twice the capacity."}
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        {(!modular || gilded) && (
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
        )}
        {modular && (
          <label className="flex min-h-10 items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={chooseParts}
              onChange={(e) => setChooseParts(e.target.checked)}
              className="size-4 accent-cyan-400"
            />
            Choose its parts too
          </label>
        )}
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
              <MadeBuildCard
                key={i}
                build={b}
                number={i + 1}
                goal={made!.goal}
                onUse={() => use(b, i + 1)}
              />
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Using a build replaces your mods and Forma
            {modular && chooseParts && ", and the parts shown"}.
          </p>
        </>
      )}
    </section>
  );
}

/** How well the companion build fits a goal, where each point comes from, and the maker. */
export function CompanionScorePanel() {
  const scores = useCompanionScores();
  const { modById } = useCompanionCatalog();
  const [goal, setGoal] = useState<CompanionBuildGoal>("survival");
  const selectId = useId();
  const current = scores.scores.find((s) => s.goal === goal);
  if (!current) return null;
  return (
    <section aria-labelledby="companion-score-heading" className="hud p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="companion-score-heading" className="hud-title">
          Goal score
        </h2>
        <p className="font-mono text-2xl text-slate-50">
          {current.score}
          <span className="text-sm text-slate-400"> / 100</span>
        </p>
      </div>
      <label htmlFor={selectId} className="mt-2 block text-xs text-slate-400">
        Goal
      </label>
      <select
        id={selectId}
        value={goal}
        onChange={(e) => setGoal(e.target.value as CompanionBuildGoal)}
        className={fieldClass}
      >
        {Object.entries(COMPANION_GOALS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      {!scores.valid && (
        <p className="mt-3 text-sm text-amber-200">
          This build has problems to fix, so it can&apos;t be used as it is.
        </p>
      )}
      <CompanionBuildMaker goal={goal} />
      <ul className="mt-2 divide-y divide-slate-800">
        {current.parts.map((p) => (
          <PartRow key={p.measure} part={p} />
        ))}
      </ul>
      {current.picks.length > 0 && (
        <p className="mt-1 text-xs text-slate-300">
          <span className="text-slate-400">Counted: </span>
          {current.picks.map((p) => `${modById.get(p.id)?.name ?? p.id} (${p.points})`).join(", ")}
        </p>
      )}
      <p className="mt-2 text-xs text-slate-300">Not in this score: {current.notSeen}.</p>
      <details className="mt-2 text-xs text-slate-400">
        <summary className="cursor-pointer text-slate-300">How scores work</summary>
        <div className="mt-2 space-y-2">
          <p>
            A score is a guide, not a ranking. The points are this site&apos;s own opinion of what
            suits each goal, not game data.
          </p>
          <p>
            Toughness is effective health: Health with Armor&apos;s damage reduction (armor ÷ (armor
            + 300), the Warframe formula: the wiki doesn&apos;t say what companions use), plus
            Shields, compared with the same companion with no mods or parts. Precepts and mods that
            do something no number shows, like Vacuum or Regen, earn the points listed for them, up
            to the line&apos;s total.
          </p>
        </div>
      </details>
    </section>
  );
}
