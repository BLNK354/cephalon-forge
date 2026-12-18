"use client";

import { useMemo, useState } from "react";
import {
  checkRiven,
  formatRivenValue,
  isRivenBonus,
  rivenClass,
  rivenLabel,
  rivenStat,
  rivenStatsFor,
  rivenValueRange,
  type RivenClass,
} from "@cephalon-forge/build-engine";
import { RIVEN_MAX_RANK, RIVEN_POLARITIES, type Riven, type Weapon } from "@cephalon-forge/shared";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { polarityLabel } from "@/components/builder/labels";
import { useWeaponEditor } from "./WeaponEditorContext";

export function rivenName(weapon: Pick<Weapon, "familyName">): string {
  return `${weapon.familyName} Riven`;
}

/** The Riven's traits as the game shows them. */
export function rivenLines(riven: Riven, cls: RivenClass): string[] {
  return riven.stats.flatMap((s) => {
    const def = rivenStat(s.statId);
    return def ? [formatRivenValue(def, s.value, cls)] : [];
  });
}

/** A Riven card, for the collection and the slots. */
export function RivenCardFace(props: {
  riven: Riven;
  weapon: Weapon;
  cost?: number;
  note?: string;
}) {
  const { riven, weapon } = props;
  return (
    <span className="rarity-riven block rounded-md border border-violet-300/40 bg-linear-to-b from-violet-950/80 to-slate-950 p-2 text-left">
      <span className="flex items-center justify-between gap-1 text-xs text-violet-200">
        <span>{props.cost === undefined ? "" : `${props.cost}`}</span>
        <PolarityGlyph polarity={riven.polarity} className="h-4 w-4" />
      </span>
      <span className="mt-1 block truncate text-sm font-semibold text-violet-100">
        {rivenName(weapon)}
      </span>
      <span className="mt-1 block space-y-0.5 text-[11px] leading-tight text-slate-300">
        {rivenLines(riven, rivenClass(weapon)).map((l) => (
          <span key={l} className="block">
            {l}
          </span>
        ))}
      </span>
      {props.note && <span className="mt-1 block text-[11px] text-rose-200">{props.note}</span>}
    </span>
  );
}

interface DraftStat {
  key: number;
  statId: string;
  text: string;
}

const inputClass =
  "rounded border border-slate-700 bg-slate-950/80 px-2 py-1.5 text-sm text-slate-100 focus:border-violet-300 focus:outline-none";

/**
 * Typing in a Riven: polarity, rank, capacity cost and 2 to 4 traits as the game shows them.
 * The engine checks the traits as they're typed.
 */
export function RivenEditor() {
  const open = useWeaponEditor((s) => s.rivenEditorOpen);
  const riven = useWeaponEditor((s) => s.configuration.riven);
  if (!open) return null;
  // A fresh form each time the dialog opens.
  return <RivenDialog initial={riven} />;
}

function RivenDialog({ initial }: { initial: Riven | undefined }) {
  const weapon = useWeaponEditor((s) => s.weapon);
  const openRivenEditor = useWeaponEditor((s) => s.openRivenEditor);
  const saveRiven = useWeaponEditor((s) => s.saveRiven);
  const deleteRiven = useWeaponEditor((s) => s.deleteRiven);
  const cls = rivenClass(weapon);
  const choices = useMemo(() => rivenStatsFor(weapon), [weapon]);

  const [polarity, setPolarity] = useState<Riven["polarity"]>(initial?.polarity ?? "madurai");
  const [rank, setRank] = useState(initial?.rank ?? RIVEN_MAX_RANK);
  const [drain, setDrain] = useState(String(initial?.drain ?? 18));
  const [stats, setStats] = useState<DraftStat[]>(
    initial?.stats.map((s, i) => ({ key: i, statId: s.statId, text: String(s.value) })) ?? [
      { key: 0, statId: "", text: "" },
      { key: 1, statId: "", text: "" },
    ],
  );
  const [nextKey, setNextKey] = useState(stats.length);

  const parsed = stats
    .filter((s) => s.statId && s.text.trim() !== "" && Number.isFinite(Number(s.text)))
    .map((s) => ({ statId: s.statId, value: Number(s.text) }));
  const drainValue = Number(drain);
  const draft: Riven = {
    polarity,
    rank,
    drain: Number.isInteger(drainValue) ? drainValue : 0,
    stats: parsed,
  };
  const check = parsed.length > 0 ? checkRiven(draft, weapon) : null;
  const complete =
    parsed.length >= 2 &&
    Number.isInteger(drainValue) &&
    drainValue >= 0 &&
    drainValue <= 40 &&
    check?.errors.length === 0;

  // Bonuses and curse as typed, for each trait's range.
  const bonuses = parsed.filter((s) => {
    const def = rivenStat(s.statId);
    return def && isRivenBonus(def, s.value);
  }).length;
  const curse = parsed.length - bonuses > 0;

  function rangeText(statId: string, text: string): string | null {
    const def = rivenStat(statId);
    const value = Number(text);
    if (!def || text === "" || !Number.isFinite(value)) return null;
    const bonus = isRivenBonus(def, value);
    const count = Math.min(3, Math.max(2, bonuses));
    const range = rivenValueRange(def, cls, rank, count, curse, bonus);
    if (!range) return null;
    const short = (v: number) =>
      formatRivenValue(def, v, cls).replace(` ${rivenLabel(def, cls)}`, "");
    return `${bonus ? "Bonus" : "Curse"} rolls ${short(range.min)} to ${short(range.max)} at rank ${rank}`;
  }

  const update = (key: number, change: Partial<DraftStat>) =>
    setStats(stats.map((s) => (s.key === key ? { ...s, ...change } : s)));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="riven-heading"
        onKeyDown={(e) => e.key === "Escape" && openRivenEditor(false)}
        className="hud max-h-full w-full max-w-lg overflow-y-auto p-5"
      >
        <h2 id="riven-heading" className="text-lg font-semibold text-violet-100">
          {rivenName(weapon)}
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Type in your Riven as the game shows it. Percent traits are the percent number (180 for
          +180%), curses are negative, and faction traits are the multiplier (1.5 for x1.5).
        </p>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (complete) saveRiven(draft);
          }}
        >
          <fieldset>
            <legend className="text-sm text-slate-300">Polarity</legend>
            <div className="mt-1 flex gap-1">
              {RIVEN_POLARITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-label={polarityLabel(p)}
                  aria-pressed={polarity === p}
                  onClick={() => setPolarity(p)}
                  className="flex h-10 w-12 items-center justify-center rounded border border-slate-700 text-slate-300 hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-violet-300 aria-pressed:border-violet-300 aria-pressed:bg-violet-300/10 aria-pressed:text-violet-100"
                >
                  <PolarityGlyph polarity={p} className="h-5 w-5" />
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-4">
            <label className="flex flex-col gap-1 text-sm text-slate-300">
              Rank
              <select
                value={rank}
                onChange={(e) => setRank(Number(e.target.value))}
                className={inputClass}
              >
                {Array.from({ length: RIVEN_MAX_RANK + 1 }, (_, r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-slate-300">
              Capacity cost
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={40}
                value={drain}
                onChange={(e) => setDrain(e.target.value)}
                className={`${inputClass} w-24`}
                aria-describedby="riven-drain-hint"
              />
            </label>
            <p id="riven-drain-hint" className="basis-full text-xs text-slate-500">
              The number on the Riven&apos;s card at this rank, before any Forma.
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm text-slate-300">Traits</legend>
            {stats.map((s, i) => {
              const hint = rangeText(s.statId, s.text);
              return (
                <div key={s.key} className="space-y-1">
                  <div className="flex gap-2">
                    <select
                      aria-label={`Trait ${i + 1}`}
                      value={s.statId}
                      onChange={(e) => update(s.key, { statId: e.target.value })}
                      className={`${inputClass} min-w-0 flex-1`}
                    >
                      <option value="">Choose a trait</option>
                      {choices.map((c) => (
                        <option key={c.id} value={c.id}>
                          {rivenLabel(c, cls)}
                          {c.spliced ? " (spliced)" : ""}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      aria-label={`Trait ${i + 1} value`}
                      value={s.text}
                      onChange={(e) => update(s.key, { text: e.target.value })}
                      className={`${inputClass} w-24`}
                    />
                    <button
                      type="button"
                      aria-label={`Remove trait ${i + 1}`}
                      onClick={() => setStats(stats.filter((x) => x.key !== s.key))}
                      className="rounded px-2 text-slate-400 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-violet-300"
                    >
                      ✕
                    </button>
                  </div>
                  {hint && <p className="text-xs text-slate-500">{hint}</p>}
                </div>
              );
            })}
            {stats.length < 4 && (
              <button
                type="button"
                onClick={() => {
                  setStats([...stats, { key: nextKey, statId: "", text: "" }]);
                  setNextKey(nextKey + 1);
                }}
                className="text-sm text-violet-200 underline hover:text-violet-100"
              >
                Add a trait
              </button>
            )}
          </fieldset>

          {check && (check.errors.length > 0 || check.warnings.length > 0) && (
            <ul className="space-y-1 text-sm" aria-live="polite">
              {check.errors.map((e) => (
                <li key={e.message} className="text-rose-300">
                  {e.message}
                </li>
              ))}
              {check.warnings.map((w) => (
                <li key={w.message} className="text-amber-200">
                  {w.message}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!complete}
              className="min-h-10 rounded-md bg-violet-300 px-4 text-sm font-medium text-slate-950 hover:bg-violet-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:opacity-40"
            >
              Save Riven
            </button>
            <button
              type="button"
              onClick={() => openRivenEditor(false)}
              className="min-h-10 rounded-md px-4 text-sm text-slate-300 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-violet-300"
            >
              Cancel
            </button>
            {initial && (
              <button
                type="button"
                onClick={deleteRiven}
                className="ml-auto min-h-10 rounded-md px-4 text-sm text-rose-300 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-rose-300"
              >
                Delete Riven
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
