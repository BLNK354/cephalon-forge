import type {
  LoadoutSummary,
  LoadoutWeaponSummary,
  WeaponLean,
} from "@cephalon-forge/build-engine";
import { LOADOUT_SLOT_LABELS } from "@cephalon-forge/shared";

const LEAN_LABEL: Record<WeaponLean, string> = {
  critical: "Critical hits",
  status: "Status",
  both: "Both",
  neither: "Neither",
};

const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const percent = (v: number) => `${Math.round(v * 1000) / 10}%`;
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A number, and what the aura makes of it when it changes it. */
function WithAura({ without, value }: { without: number | null; value: number | null }) {
  if (value === null) return <span className="text-slate-500">—</span>;
  if (without === null || Math.abs(value - without) < 0.5) return <>{whole.format(value)}</>;
  return (
    <>
      <span className="text-slate-400 line-through decoration-slate-600">
        {whole.format(without)}
      </span>{" "}
      <span className="text-emerald-300">{whole.format(value)}</span>
    </>
  );
}

function WeaponRow({ w }: { w: LoadoutWeaponSummary }) {
  return (
    <tr className="border-t border-slate-800 align-top">
      <th scope="row" className="py-2 pr-3 text-left font-normal">
        <span className="block text-xs text-slate-400">{LOADOUT_SLOT_LABELS[w.slot]}</span>
        <span className="text-slate-100">{w.weaponName}</span>
        {w.auraEffects.length > 0 && (
          <span className="mt-0.5 block text-xs text-emerald-300">
            {w.auraEffects.map((t) => t.replace(/^Squad receives /i, "")).join(", ")} from your
            Warframe&apos;s aura
          </span>
        )}
      </th>
      <td className="py-2 pr-3 text-right font-mono">
        <WithAura without={w.without.averageShot} value={w.with.averageShot} />
      </td>
      <td className="py-2 pr-3 text-right font-mono">
        <WithAura without={w.without.burstDps} value={w.with.burstDps} />
      </td>
      <td className="py-2 pr-3">
        {LEAN_LABEL[w.lean]}
        <span className="block text-xs text-slate-400">
          {percent(w.criticalChance)} crit · {percent(w.statusChance)} status
        </span>
      </td>
      <td className="py-2">{w.damageTypes.map(title).join(", ") || "—"}</td>
    </tr>
  );
}

/** What the aura adds to each weapon, and notes about the whole loadout. */
export function LoadoutSummaryPanel({ summary }: { summary: LoadoutSummary }) {
  return (
    <section aria-labelledby="together-heading" className="hud p-4">
      <h2 id="together-heading" className="hud-title">
        How the pieces work together
      </h2>
      <p className="mt-2 text-sm text-slate-300">
        {summary.auras.length > 0
          ? `Aura: ${summary.auras.map((a) => `${a.name} (rank ${a.rank})`).join(", ")}.`
          : "The Warframe has no aura, or no Warframe is chosen."}{" "}
        Numbers are per hit and per second with no enemies, armour or conditions.
      </p>
      {summary.weapons.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm text-slate-200">
            <caption className="sr-only">Weapons with the aura</caption>
            <thead>
              <tr className="text-left text-xs text-slate-400">
                <th scope="col" className="pb-1 font-normal">
                  Weapon
                </th>
                <th scope="col" className="pb-1 text-right font-normal">
                  Average hit
                </th>
                <th scope="col" className="pb-1 text-right font-normal">
                  Burst DPS
                </th>
                <th scope="col" className="pb-1 font-normal">
                  Leans on
                </th>
                <th scope="col" className="pb-1 font-normal">
                  Damage types
                </th>
              </tr>
            </thead>
            <tbody>
              {summary.weapons.map((w) => (
                <WeaponRow key={w.slot} w={w} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {summary.notes.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-100">Notes</h3>
          <p className="text-xs text-slate-400">Notes, not scores: each says why it&apos;s here.</p>
          <ul aria-label="Loadout notes" className="mt-2 space-y-2 text-sm">
            {summary.notes.map((n) => (
              <li key={n.id}>
                <span className="text-slate-100">{n.text}</span>
                <span className="block text-xs text-slate-400">{n.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
