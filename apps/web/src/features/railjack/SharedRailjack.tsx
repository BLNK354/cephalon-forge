import type { RailjackResult } from "@cephalon-forge/build-engine";
import { GameArt } from "@/components/game/GameArt";

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

/** A shared Railjack build: its Plexus mods, components, armaments and main numbers. Read-only. */
export function SharedRailjack({ result }: { result: RailjackResult }) {
  const mods = result.slots.filter((s) => s.mod);
  return (
    <div className="space-y-3 text-sm">
      {mods.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {mods.map((s) => (
            <li key={s.slotId} className="flex items-center gap-2">
              <GameArt folder="plexus-mods" id={s.mod!.id} className="h-8 w-8 object-contain" />
              <span className="text-slate-200">
                {s.mod!.name} <span className="text-slate-500">rank {s.rank}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-slate-300">{result.components.map((c) => c.component.name).join(" · ")}</p>
      <ul className="space-y-1 text-slate-300">
        {result.armaments
          .filter((a) => a.role !== "artillery")
          .map((a) => (
            <li key={a.role}>
              {a.role === "pilot" ? "Pilot" : a.role === "gunner" ? "Side turrets" : "Ordnance"}:{" "}
              <span className="text-slate-100">{a.armament.name}</span>
              {a.dps !== null && (
                <>
                  {" "}
                  · <span className="tabular-nums">{number.format(a.dps)}</span> a second
                </>
              )}
            </li>
          ))}
      </ul>
      <p className="text-slate-300">
        Effective hull{" "}
        <span className="text-slate-100 tabular-nums">
          {number.format(result.stats.effectiveHull)}
        </span>
        , shields{" "}
        <span className="text-slate-100 tabular-nums">{number.format(result.stats.shields)}</span>,
        speed{" "}
        <span className="text-slate-100 tabular-nums">{number.format(result.stats.speed)}</span> m/s
      </p>
    </div>
  );
}
