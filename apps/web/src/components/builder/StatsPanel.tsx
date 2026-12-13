"use client";

import type { StatLine } from "@cephalon-forge/build-engine";
import { useCalculation } from "./EditorContext";

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
const signedPct = (n: number) => `${n >= 0 ? "+" : ""}${pct(n)}`;

function bonusClass(bonus: number) {
  if (bonus > 0) return "text-emerald-300";
  if (bonus < 0) return "text-rose-300";
  return "text-slate-400";
}

function StatRow({ line, note }: { line: StatLine; note?: string }) {
  let value: string;
  if (line.unit === "percent") value = pct(line.value ?? 1);
  else if (line.unit === "multiplier") value = (line.value ?? 0).toFixed(2);
  else if (line.unit === "count") value = `+${line.flat}`;
  else if (line.flat === 0) value = signedPct(line.bonus);
  else if (line.bonus === 0) value = `+${line.flat}`;
  else value = `${signedPct(line.bonus)}, +${line.flat}`;

  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
      <dt className="text-slate-300">
        {line.label}
        {note && <span className="block text-xs text-slate-500">{note}</span>}
      </dt>
      <dd className="text-right font-mono">
        <span className="text-slate-100">{value}</span>
        {line.unit !== "bonus" && line.bonus !== 0 && (
          <span className={`ml-2 text-xs ${bonusClass(line.bonus)}`}>{signedPct(line.bonus)}</span>
        )}
      </dd>
    </div>
  );
}

export function StatsPanel() {
  const { statLines } = useCalculation();
  const ability = statLines.filter((l) => l.group === "ability");
  const survivability = statLines.filter((l) => l.group === "survivability");
  const movement = statLines.filter((l) => l.group === "movement");
  const efficiency = ability.find((l) => l.statId === "abilityEfficiency");

  return (
    <section
      aria-labelledby="stats-heading"
      className="rounded-lg border border-slate-800 bg-slate-900/60 p-5"
    >
      <h2 id="stats-heading" className="text-sm font-semibold text-slate-200">
        Stats
      </h2>
      <div className="mt-3 grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Abilities
          </h3>
          <dl className="mt-1 divide-y divide-slate-800">
            {ability.map((l) => (
              <StatRow
                key={l.statId}
                line={l}
                note={l.statId === "abilityRange" ? "Stacking rule unconfirmed" : undefined}
              />
            ))}
          </dl>
          {efficiency?.energyCostMultiplier !== undefined && (
            <p className="mt-2 text-xs text-slate-400">
              Energy cost:{" "}
              <span className="font-mono text-slate-200">
                {pct(efficiency.energyCostMultiplier)}
              </span>{" "}
              of base
              {efficiency.energyCostMultiplier === 0.25 && " (minimum)"}
            </p>
          )}
        </div>
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Bonuses</h3>
          <dl className="mt-1 divide-y divide-slate-800">
            {survivability.map((l) => (
              <StatRow key={l.statId} line={l} />
            ))}
            {movement.map((l) => (
              <StatRow key={l.statId} line={l} />
            ))}
          </dl>
          <p className="mt-2 text-xs text-slate-500">
            Percentages multiply the Warframe&apos;s rank 30 value, and flat amounts are added
            after. The data source doesn&apos;t include rank 30 values, so totals aren&apos;t shown.
          </p>
        </div>
      </div>
    </section>
  );
}

/** Which effect lines of each equipped mod, arcane and shard are calculated. */
export function CoveragePanel() {
  const { coverage } = useCalculation();
  if (coverage.length === 0) return null;

  // By slot, so two shards of the same kind stay separate entries.
  const bySlot = new Map<string, typeof coverage>();
  for (const c of coverage) {
    const key = c.slotId ?? c.sourceId;
    bySlot.set(key, [...(bySlot.get(key) ?? []), c]);
  }
  const calculated = coverage.filter((c) => c.implementation === "implemented").length;

  return (
    <section
      aria-labelledby="coverage-heading"
      className="rounded-lg border border-slate-800 bg-slate-900/60 p-5"
    >
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-slate-200">
          <span id="coverage-heading">Effect coverage</span>{" "}
          <span className="font-normal text-slate-400">
            · {calculated} of {coverage.length} effects calculated
          </span>
        </summary>
        <ul className="mt-3 space-y-3 text-sm">
          {[...bySlot.entries()].map(([slot, items]) => (
            <li key={slot}>
              <p className="font-medium text-slate-200">{items[0]!.sourceName}</p>
              <ul className="mt-1 space-y-0.5">
                {items.map((c, i) => (
                  <li key={i} className="flex gap-2 text-xs">
                    <span
                      className={
                        c.implementation === "implemented" ? "text-emerald-300" : "text-slate-500"
                      }
                      aria-label={
                        c.implementation === "implemented" ? "Calculated" : "Not calculated"
                      }
                    >
                      {c.implementation === "implemented" ? "✓" : "—"}
                    </span>
                    <span
                      className={
                        c.implementation === "implemented" ? "text-slate-300" : "text-slate-500"
                      }
                    >
                      {c.text}
                      {c.implementation === "implemented" && c.verification === "unverified" && (
                        <span className="text-amber-300"> (unconfirmed rule)</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
