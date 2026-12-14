import { LEVEL_TEST, type SurvivableLevel } from "@cephalon-forge/build-engine";

/** The highest enemy level the build survives. Opens to show what the number means. */
export function LevelCounter({ survival }: { survival: SurvivableLevel }) {
  const values: [string, number][] = [
    ["Health", survival.health],
    ["Shields", survival.shields],
    ["Armor", survival.armor],
  ];
  return (
    <details className="level-counter relative">
      <summary
        aria-label={`Max level ${survival.level}. What this means`}
        className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md border border-amber-200/40 bg-slate-950/60 px-3 hover:border-amber-200 focus-visible:outline-2 focus-visible:outline-cyan-300 [&::-webkit-details-marker]:hidden"
      >
        <span className="text-xs text-slate-300">Max level</span>
        <span className="font-display text-2xl leading-none font-semibold text-(--gold)">
          {survival.level}
        </span>
      </summary>
      <div className="absolute top-full left-0 z-40 mt-2 w-72 space-y-2 rounded-lg border border-slate-600 bg-slate-950 p-4 text-sm text-slate-300 shadow-xl">
        <p>
          At level {survival.level}, this build survives {LEVEL_TEST.hits} hits in a row from a{" "}
          {LEVEL_TEST.enemy} ({survival.hitDamage} damage each). One level higher, it doesn&apos;t.
        </p>
        <dl className="grid grid-cols-3 gap-2">
          {values.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="font-mono text-slate-100">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-slate-400">
          This is about staying alive, not how fast you kill. Abilities, weapons, healing, and
          damage reduction from mods such as Adaptation aren&apos;t counted, so a good player can go
          well past it.
        </p>
      </div>
    </details>
  );
}
