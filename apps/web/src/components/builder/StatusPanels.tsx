import type { BuildCalculationResult } from "@cephalon-forge/build-engine";
export function CapacityPanel({ result }: { result: BuildCalculationResult }) {
  const { capacity } = result;
  const over = capacity.remaining < 0;
  const pct = capacity.maximum > 0 ? Math.min(100, (capacity.used / capacity.maximum) * 100) : 0;

  return (
    <section aria-labelledby="capacity-heading" className="hud p-4">
      <div className="flex items-baseline justify-between">
        <h2 id="capacity-heading" className="hud-title">
          Capacity
        </h2>
        <p className={`font-mono text-lg ${over ? "text-rose-300" : "text-slate-100"}`}>
          {capacity.remaining}
          <span className="text-sm text-slate-500"> / {capacity.maximum} left</span>
        </p>
      </div>
      <div
        className="capacity-bar mt-3"
        role="meter"
        aria-label="Capacity used"
        aria-valuemin={0}
        aria-valuemax={capacity.maximum}
        aria-valuenow={capacity.used}
      >
        <div
          className={`h-full transition-[width] duration-300 ${over ? "bg-rose-500" : "bg-cyan-300"}`}
          style={{ width: `${over ? 100 : pct}%` }}
        />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-slate-500">Base</dt>
          <dd className="font-mono text-slate-200">{capacity.base}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Aura</dt>
          <dd className="font-mono text-slate-200">+{capacity.auraBonus}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Used</dt>
          <dd className="font-mono text-slate-200">{capacity.used}</dd>
        </div>
      </dl>
    </section>
  );
}

export function IssuesPanel({ result }: { result: BuildCalculationResult }) {
  const { errors, warnings, rules, valid } = result;
  const uncertain = rules.filter((r) => r.status !== "verified");

  return (
    <section aria-labelledby="issues-heading" className="hud p-4">
      <h2 id="issues-heading" className="hud-title">
        Validation
      </h2>
      <p className={`mt-2 text-sm ${valid ? "text-emerald-300" : "text-rose-300"}`} role="status">
        {valid
          ? "Build is valid under the implemented rules."
          : `${errors.length} problem${errors.length === 1 ? "" : "s"} to fix`}
      </p>
      {errors.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-rose-300">
          {errors.map((e, i) => (
            <li key={i}>{e.message}</li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-amber-200">
          {warnings.map((w, i) => (
            <li key={i}>⚠ {w.message}</li>
          ))}
        </ul>
      )}
      {uncertain.length > 0 && (
        <details className="mt-3 text-xs text-slate-400">
          <summary className="cursor-pointer text-slate-300">
            {uncertain.length} rule{uncertain.length === 1 ? "" : "s"} used here{" "}
            {uncertain.length === 1 ? "isn't" : "aren't"} fully confirmed
          </summary>
          <ul className="mt-2 space-y-1">
            {uncertain.map((r) => (
              <li key={r.ruleId}>
                <span className="text-slate-300">
                  {r.status === "conflicting" ? "Sources disagree" : "Unconfirmed"}:
                </span>{" "}
                {r.summary}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
