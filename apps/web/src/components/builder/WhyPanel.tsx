"use client";

import type { ItemExplanation } from "@cephalon-forge/build-engine";
import { BUILD_GOALS } from "@cephalon-forge/shared";
import { useItemExplanation } from "./EditorContext";
import { pct, statValue } from "./statText";

type ItemKind = "mod" | "arcane" | "shard";

interface Change {
  label: string;
  without: string;
  with: string;
  /** Whether the item makes this number better. Null when it's neither. */
  better: boolean | null;
}

const GOALS_SHOWN = 3;

function statChanges(e: ItemExplanation): Change[] {
  const rows: Change[] = e.stats.map((s) => ({
    label: s.label,
    without: s.a ? statValue(s.a) : "0",
    with: s.b ? statValue(s.b) : "0",
    better: s.higher && s.higher === "b",
  }));
  if (e.energyCost) {
    rows.push({
      label: "Energy cost",
      without: pct(e.energyCost.without),
      with: pct(e.energyCost.with),
      better: e.energyCost.with < e.energyCost.without,
    });
  }
  if (e.level) {
    rows.push({
      label: "Max level",
      without: String(e.level.without),
      with: String(e.level.with),
      better: e.level.with > e.level.without,
    });
  }
  return rows;
}

function ChangeList({ rows }: { rows: Change[] }) {
  return (
    <dl className="divide-y divide-slate-800">
      {rows.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
          <dt className="text-slate-300">{r.label}</dt>
          <dd className="text-right font-mono text-slate-400">
            {r.without} <span aria-hidden>→</span>
            <span className="sr-only">to</span>{" "}
            <span
              className={
                r.better === null
                  ? "text-slate-100"
                  : r.better
                    ? "text-emerald-300"
                    : "text-rose-300"
              }
            >
              {r.with}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What the item in a slot does for this build: the same build without it, then with it. */
export function WhyPanel({ slotId, kind }: { slotId: string; kind: ItemKind }) {
  const e = useItemExplanation(slotId);
  if (!e) return null;
  const changes = statChanges(e);
  const goals = e.scores.slice(0, GOALS_SHOWN).map((s) => ({
    label: BUILD_GOALS[s.goal],
    without: String(s.without),
    with: String(s.with),
    better: s.with > s.without,
  }));

  return (
    <section
      aria-labelledby="why-heading"
      className="space-y-3 border-t border-slate-800 pt-4 text-sm"
    >
      <div>
        <h3 id="why-heading" className="font-medium text-slate-100">
          Why this {kind}?
        </h3>
        {e.counted && changes.length > 0 && (
          <p className="text-xs text-slate-400">Your build without it → with it</p>
        )}
      </div>

      {!e.counted ? (
        <p className="text-slate-300">
          It adds nothing yet. Fix the problem shown above and its effects will count.
        </p>
      ) : (
        <>
          {changes.length > 0 ? (
            <ChangeList rows={changes} />
          ) : (
            <p className="text-slate-300">
              It doesn&apos;t change any number this site calculates.
            </p>
          )}
          {e.efficiencyWasted && (
            <p className="text-amber-200">
              Energy costs are already as low as they go without it, so its Ability Efficiency adds
              nothing.
            </p>
          )}
          {e.overCapacityWithout > 0 && (
            <p className="text-slate-300">
              Without its capacity, this build would be {e.overCapacityWithout} over the limit.
            </p>
          )}
          {goals.length > 0 && (
            <div>
              <h4 className="text-xs text-slate-400">
                {e.scores.length > GOALS_SHOWN ? "Goal scores it changes most" : "Goal scores"}
              </h4>
              <ChangeList rows={goals} />
            </div>
          )}
          {(e.notCalculated.length > 0 || e.setBonus) && (
            <div>
              <h4 className="text-xs text-slate-400">
                Also does this, but it isn&apos;t calculated
              </h4>
              <ul className="mt-1 list-disc space-y-1 pl-4 whitespace-pre-line text-slate-300">
                {e.notCalculated.map((text, i) => (
                  <li key={i}>{text}</li>
                ))}
                {e.setBonus && <li>A bonus for using more mods from its set</li>}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
