"use client";

import { useId, useRef, useState } from "react";
import {
  VEHICLE_GOALS,
  type ArchwingScorePart,
  type MadeArchwingBuild,
  type ScoredVehicleKind,
  type VehicleBuildGoal,
} from "@cephalon-forge/build-engine";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import { fieldClass } from "@/features/community/styles";
import {
  useArchwingBuildMaker,
  useArchwingCatalog,
  useArchwingEditor,
  useArchwingEditorStore,
  useArchwingScores,
  useVehicle,
} from "./ArchwingEditorContext";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const FORMA_CHOICES = [0, 1, 2, 3, 4, 5, 6];
const formaText = (n: number) => (n === 0 ? "No Forma" : `${n} Forma`);

function amountText(part: ArchwingScorePart, n: number) {
  if (part.measure.startsWith("ability")) return `${Math.round(n * 100)}%`;
  return `${n.toFixed(2)}×`;
}

function PartRow({ part }: { part: ArchwingScorePart }) {
  const { label } = useVehicle();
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
        {amountText(part, part.amount)} now, all points at {amountText(part, part.target)}
        {part.measure.startsWith("ability") ? "" : ` the ${label} with no mods`}
      </p>
    </li>
  );
}

function MadeBuildCard(props: { build: MadeArchwingBuild; number: number; onUse: () => void }) {
  const { build, number } = props;
  const { modById } = useArchwingCatalog();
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
      <p className="mt-1 text-xs text-slate-300">
        {mods
          .filter((s) => added.has(s.modId!))
          .map((s) => modById.get(s.modId!)?.name ?? s.modId)
          .join(", ")}
      </p>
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

/** Makes whole Archwing or Necramech builds for the chosen goal, within a Forma limit. */
function ArchwingBuildMaker({ goal }: { goal: VehicleBuildGoal }) {
  const make = useArchwingBuildMaker();
  const store = useArchwingEditorStore();
  const hasMods = useArchwingEditor((s) => s.configuration.slots.some((slot) => slot.modId));
  const reactor = useArchwingEditor((s) => s.configuration.orokinReactor);
  const [maxForma, setMaxForma] = useState(4);
  const [keepMods, setKeepMods] = useState(true);
  const [working, setWorking] = useState(false);
  const [made, setMade] = useState<{ goal: VehicleBuildGoal; builds: MadeArchwingBuild[] } | null>(
    null,
  );
  const [undo, setUndo] = useState<{ number: number; before: BuildConfiguration } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const formaId = useId();
  const builds = made?.goal === goal ? made.builds : null;

  function run() {
    setWorking(true);
    setUndo(null);
    setTimeout(() => {
      setMade({ goal, builds: make(goal, { maxForma, keepMods: keepMods && hasMods }) });
      setWorking(false);
    }, 0);
  }

  function use(build: MadeArchwingBuild, number: number) {
    const before = store.getState().configuration;
    store.getState().applyConfiguration(build.configuration);
    setUndo({ number, before });
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section
      aria-labelledby="archwing-maker-heading"
      className="mt-4 border-t border-slate-800 pt-3"
    >
      <h3
        id="archwing-maker-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Make a whole build
      </h3>
      <p className="mt-1 text-xs text-slate-400">
        Picks every mod for this goal at max rank.
        {!reactor && " Turn on the Orokin Reactor first for twice the capacity."}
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
          <p className="text-xs text-slate-400">Using a build replaces your mods and Forma.</p>
        </>
      )}
    </section>
  );
}

/** How well the build fits a goal, where each point comes from, and the maker. */
export function ArchwingScorePanel() {
  const vehicle = useVehicle();
  const scores = useArchwingScores();
  const [goal, setGoal] = useState<VehicleBuildGoal>("survival");
  const selectId = useId();
  const current = scores.scores.find((s) => s.goal === goal);
  if (!current) return null;
  return (
    <section aria-labelledby="archwing-score-heading" className="hud p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="archwing-score-heading" className="hud-title">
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
        onChange={(e) => setGoal(e.target.value as VehicleBuildGoal)}
        className={fieldClass}
      >
        {Object.entries(VEHICLE_GOALS[vehicle.kind as ScoredVehicleKind]).map(([id, label]) => (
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
      <ArchwingBuildMaker goal={goal} />
      <ul className="mt-2 divide-y divide-slate-800">
        {current.parts.map((p) => (
          <PartRow key={p.measure} part={p} />
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-300">Not in this score: {current.notSeen}.</p>
      <details className="mt-2 text-xs text-slate-400">
        <summary className="cursor-pointer text-slate-300">How scores work</summary>
        <div className="mt-2 space-y-2">
          <p>
            A score is a guide, not a ranking. Each line earns its points from no gain up to a
            target this site chose, near what the best mods reach; past the target more doesn&apos;t
            score.
          </p>
          <p>
            Toughness is effective health: Health with Armor&apos;s damage reduction (armor ÷ (armor
            + 300), the Warframe formula: the {vehicle.label} pages don&apos;t give another), plus
            Shields, compared with the same {vehicle.label} with no mods.
          </p>
        </div>
      </details>
    </section>
  );
}
