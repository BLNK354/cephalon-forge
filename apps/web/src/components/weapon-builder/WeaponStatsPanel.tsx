import type { DamageType } from "@cephalon-forge/shared";
import {
  MAX_COMBO_MULTIPLIER,
  type WeaponCalculationResult,
  type WeaponStatLine,
} from "@cephalon-forge/build-engine";
import { DAMAGE_LABEL, percent, short } from "@/components/weapons/labels";

export function formatWeaponStat(value: number | null, unit: WeaponStatLine["unit"]): string {
  if (value === null) return "—";
  switch (unit) {
    case "percent":
      return percent(value);
    case "multiplier":
      return `${short(value)}×`;
    case "perSecond":
      return `${short(value)}/s`;
    case "seconds":
      return `${short(value)} s`;
    case "metres":
      return `${short(value)} m`;
    default:
      return short(value);
  }
}

/** Better, worse or unchanged against the unmodded weapon. Reload and charge time: lower is better. */
function changeClass(line: WeaponStatLine): string {
  if (line.base === null || line.value === null || Math.abs(line.value - line.base) < 1e-9)
    return "text-slate-100";
  const lowerIsBetter = line.unit === "seconds";
  return line.value > line.base !== lowerIsBetter ? "text-emerald-300" : "text-rose-300";
}

/** Arsenal stats next to the unmodded weapon's, then damage by type. */
export function WeaponStatsPanel({ result }: { result: WeaponCalculationResult }) {
  const damage = Object.entries(result.stats.damage) as [DamageType, number][];
  return (
    <section aria-labelledby="weapon-stats-heading" className="hud p-4">
      <h2 id="weapon-stats-heading" className="hud-title">
        Arsenal stats
      </h2>
      <dl className="mt-3 divide-y divide-slate-800/80">
        {result.statLines.map((line) => (
          <div
            key={line.statId}
            className="flex items-baseline justify-between gap-3 py-1.5 text-sm"
          >
            <dt className="text-slate-300">{line.label}</dt>
            <dd className="text-right font-mono">
              <span className={changeClass(line)}>{formatWeaponStat(line.value, line.unit)}</span>
              {line.base !== null && line.value !== line.base && (
                <span className="ml-2 text-xs text-slate-500">
                  from {formatWeaponStat(line.base, line.unit)}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-4 text-xs font-semibold tracking-wide text-slate-400 uppercase">
        Damage per {result.equipment === "melee" ? "hit" : "projectile"}
      </h3>
      <dl className="mt-1 grid grid-cols-2 gap-x-4 text-sm">
        {damage.map(([type, value]) => (
          <div key={type} className="flex justify-between py-0.5">
            <dt className="text-slate-300">{DAMAGE_LABEL[type]}</dt>
            <dd className="font-mono text-slate-100">{short(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-slate-500">
        Each type is rounded the way the game does, so the total can differ a little from the
        arsenal&apos;s Damage line.
      </p>
    </section>
  );
}

/** Average shot and damage per second, with what they leave out. */
export function DamageNumbersPanel({ result }: { result: WeaponCalculationResult }) {
  const { numbers } = result;
  const rows: [string, string][] = [
    [result.equipment === "melee" ? "Average hit" : "Average shot", short(numbers.averageShot)],
  ];
  if (numbers.burstDps !== null) rows.push(["Burst damage per second", short(numbers.burstDps)]);
  if (numbers.sustainedDps !== null)
    rows.push(["Sustained (with reloads)", short(numbers.sustainedDps)]);
  if (numbers.statusPerSecond !== null)
    rows.push(["Status effects per second", short(numbers.statusPerSecond)]);
  if (numbers.effectiveFireRate !== null && numbers.effectiveFireRate !== result.stats.fireRate)
    rows.push(["Shots per second", short(numbers.effectiveFireRate)]);

  return (
    <section aria-labelledby="damage-heading" className="hud p-4">
      <h2 id="damage-heading" className="hud-title">
        Damage
      </h2>
      <p className="mt-1 text-xs text-amber-200/90">{numbers.conditions}</p>
      <dl className="mt-3 divide-y divide-slate-800/80">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <dt className="text-slate-300">{label}</dt>
            <dd className="font-mono text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-slate-500">Critical hits are averaged in.</p>
      {numbers.notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-slate-400">
          {numbers.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Heavy attack, slams, slide and follow-through, with the combo multiplier they depend on.
 * Normal attacks don't change with the combo; heavy attacks, Blood Rush and Weeping Wounds do.
 */
export function MeleePanel({
  result,
  onComboChange,
}: {
  result: WeaponCalculationResult;
  onComboChange: (combo: number) => void;
}) {
  const melee = result.melee;
  if (!melee) return null;
  const rows: [string, string][] = [];
  const heavy = melee.heavyAttack;
  if (heavy) {
    rows.push(["Heavy attack", short(heavy.damage)]);
    rows.push(["Heavy attack critical chance", percent(heavy.criticalChance)]);
    rows.push(["Heavy attack, critical hits averaged", short(heavy.averageHit)]);
    if (heavy.windUp !== null) rows.push(["Wind-up", `${short(heavy.windUp)} s`]);
  }
  if (melee.slam !== null) rows.push(["Slam", short(melee.slam)]);
  if (melee.heavySlam !== null) rows.push(["Heavy slam", short(melee.heavySlam)]);
  if (melee.slide !== null) rows.push(["Slide attack", short(melee.slide)]);
  if (melee.followThrough)
    rows.push([
      "Follow-through",
      `${short(melee.followThrough.value)} · ${short(melee.followThrough.threeEnemies)}× on 3 enemies`,
    ]);

  return (
    <section aria-labelledby="melee-heading" className="hud p-4">
      <h2 id="melee-heading" className="hud-title">
        Melee
      </h2>
      <label className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-300">
        <span>Combo multiplier</span>
        <span className="flex items-center gap-2">
          <input
            type="range"
            min={1}
            max={MAX_COMBO_MULTIPLIER}
            step={1}
            value={melee.comboMultiplier}
            onChange={(e) => onComboChange(Number(e.target.value))}
            className="w-28 accent-cyan-400"
            aria-valuetext={`${melee.comboMultiplier}×`}
          />
          <span className="w-8 text-right font-mono text-slate-100">{melee.comboMultiplier}×</span>
        </span>
      </label>
      <dl className="mt-2 divide-y divide-slate-800/80">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <dt className="text-slate-300">{label}</dt>
            <dd className="font-mono text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-slate-500">
        Heavy attacks, heavy slams, Blood Rush and Weeping Wounds use the combo multiplier; normal
        attacks don&apos;t. Slam, heavy slam and slide base damage come from the data source.
      </p>
    </section>
  );
}
