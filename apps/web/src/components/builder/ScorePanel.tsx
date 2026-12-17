"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import {
  scoreGoals,
  type BuildCalculationResult,
  type GoalScores,
  type ScorePart,
} from "@cephalon-forge/build-engine";
import { BUILD_GOALS, type BuildGoal } from "@cephalon-forge/shared";
import { fieldClass } from "@/features/community/styles";
import { BuildMaker } from "./BuildMaker";
import { RemixPanel } from "./RemixPanel";
import { Suggestions } from "./Suggestions";
import { pct, signedPct } from "./statText";

function PartRow({ part }: { part: ScorePart }) {
  const text = part.kind === "total" ? pct : signedPct;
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
        {text(part.amount)} now, all points at {text(part.target)}
      </p>
    </li>
  );
}

/** How well a build fits a goal, and where each point comes from. */
export function ScorePanel(
  props: GoalScores & {
    initialGoal?: BuildGoal;
    /** Shown under the score, for the chosen goal. */
    renderForGoal?: (goal: BuildGoal, setGoal: (goal: BuildGoal) => void) => ReactNode;
  },
) {
  const [goal, setGoal] = useState<BuildGoal>(props.initialGoal ?? "general");
  const selectId = useId();
  const current = props.scores.find((s) => s.goal === goal);
  if (!current) return null;
  const { uncounted } = props;

  return (
    <section aria-labelledby="score-heading" className="hud p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="score-heading" className="hud-title">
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
        onChange={(e) => setGoal(e.target.value as BuildGoal)}
        className={fieldClass}
      >
        {Object.entries(BUILD_GOALS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      {!props.valid && (
        <p className="mt-3 text-sm text-amber-200">
          This build has problems to fix, so it can&apos;t be used as it is.
        </p>
      )}
      {props.renderForGoal?.(goal, setGoal)}
      <ul className="mt-2 divide-y divide-slate-800">
        {current.parts.map((p) => (
          <PartRow key={p.measure} part={p} />
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-300">
        Not in this score: {current.notSeen}.
        {uncounted > 0 &&
          ` ${uncounted} effect${uncounted === 1 ? "" : "s"} of this build's items ${uncounted === 1 ? "isn't" : "aren't"} counted either.`}
      </p>
      <details className="mt-2 text-xs text-slate-400">
        <summary className="cursor-pointer text-slate-300">How scores work</summary>
        <div className="mt-2 space-y-2">
          <p>
            A score is a guide, not a ranking. The points and targets are this site&apos;s own
            opinion of what suits each goal, not game data, and they&apos;re the same for every
            Warframe. If yours doesn&apos;t use a stat, ignore that line.
          </p>
          <p>
            Ability stats earn points from 40% up. The rest count only what the build adds, not the
            Warframe&apos;s own values. Flat amounts count against 300 Health, Shields or Armor and
            200 Energy. With no mods at all, this goal scores {current.emptyScore}.
          </p>
        </div>
      </details>
    </section>
  );
}

/** The score of the build being edited. */
export function EditorScorePanel({ result }: { result: BuildCalculationResult }) {
  const scores = useMemo(() => scoreGoals(result), [result]);
  return (
    <ScorePanel
      {...scores}
      renderForGoal={(goal, setGoal) => (
        <>
          <RemixPanel goal={goal} setGoal={setGoal} />
          <Suggestions goal={goal} />
          <BuildMaker goal={goal} setGoal={setGoal} />
        </>
      )}
    />
  );
}
