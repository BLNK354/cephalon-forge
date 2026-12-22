import type { AmpResult } from "@cephalon-forge/build-engine";
import { GameArt } from "@/components/game/GameArt";

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

/** A shared Amp build: its parts, Focus school, arcanes and damage numbers. Read-only. */
export function SharedAmp({ result }: { result: AmpResult }) {
  const parts = [result.prism, result.scaffold, result.brace];
  return (
    <div className="space-y-3 text-sm">
      <ul className="flex flex-wrap gap-3">
        {parts.map((p) => (
          <li key={p.id} className="flex items-center gap-2">
            <GameArt folder="amp-parts" id={p.id} className="h-10 w-10 object-contain" />
            <span className="text-slate-200">{p.name}</span>
          </li>
        ))}
      </ul>
      <p className="text-slate-300">
        Focus school: <span className="text-slate-100">{result.school?.name ?? "none chosen"}</span>
      </p>
      {result.arcanes.length > 0 && (
        <ul className="space-y-1">
          {result.arcanes.map((a) => (
            <li key={a.slotId} className="flex items-center gap-2">
              <GameArt
                folder="operator-arcanes"
                id={a.arcane.id}
                className="h-8 w-8 object-contain"
              />
              <span className="text-slate-200">
                {a.arcane.name} <span className="text-slate-500">rank {a.rank}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <ul className="space-y-1 text-slate-300">
        {result.fires.map((f) => (
          <li key={f.mode}>
            {f.mode === "prism" ? "First fire" : "Second fire"}:{" "}
            <span className="text-slate-100 tabular-nums">{number.format(f.burstDps)}</span> a
            second while firing,{" "}
            <span className="text-slate-100 tabular-nums">{number.format(f.sustainedDps)}</span>{" "}
            over time
          </li>
        ))}
      </ul>
    </div>
  );
}
