import type { Metadata } from "next";
import Link from "next/link";
import { makeAmpBuilds } from "@cephalon-forge/build-engine";
import { ampParts, focusSchools } from "@cephalon-forge/game-data";
import { GameArt } from "@/components/game/GameArt";
import { DataSourceNote } from "@/components/shared/DataSourceNote";
import { ampName } from "@/features/operator/ampName";
import { ampEngineCatalog } from "@/lib/engineCatalog";

export const metadata: Metadata = {
  title: "Operator and Amps",
  description: "Pick an Amp prism to build an Amp, with the Operator's Focus school and arcanes.",
};

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

export default function OperatorPage() {
  const prisms = ampParts.filter((p) => p.part === "prism");
  const strongest = makeAmpBuilds(
    ampEngineCatalog,
    { fire: "both", metric: "sustained" },
    { limit: 5 },
  );
  const partName = (id: string | undefined) => (id && ampEngineCatalog.parts.get(id)?.name) || "";
  const arcaneNames = (r: (typeof strongest)[number]) =>
    r.configuration.arcanes
      .filter((a) => a.arcaneId)
      .map((a) => ampEngineCatalog.arcanes.get(a.arcaneId!)?.name)
      .join(", ");

  return (
    <div className="arsenal mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50 uppercase">
        Operator and Amps
      </h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        An Amp is built from a prism (its first fire), a scaffold (its second fire) and a brace (a
        bonus), and takes two Amp arcanes. Its build also holds the Operator&apos;s Focus school and
        two Operator arcanes. Pick a prism to build an Amp around it.
      </p>

      <section id="amps" aria-labelledby="amps-heading" className="mt-8 scroll-mt-20">
        <h2
          id="amps-heading"
          className="font-display text-2xl font-semibold tracking-wide text-slate-100 uppercase"
        >
          Amps <span className="text-base font-normal text-slate-500">({prisms.length})</span>
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {prisms.map((p) => (
            <li key={p.id}>
              <Link
                href={`/builder/amp/${p.id}`}
                className="hud block h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                <span aria-hidden className="flex h-28 items-center justify-center p-3">
                  <GameArt
                    folder="amp-parts"
                    id={p.id}
                    className="max-h-full max-w-full object-contain"
                    fallback={
                      <span className="font-display text-4xl text-cyan-300/60">
                        {p.name.slice(0, 2).toUpperCase()}
                      </span>
                    }
                  />
                </span>
                <span className="block border-t border-slate-700/50 px-3 py-2">
                  <span className="block truncate font-display text-lg leading-tight font-semibold text-slate-100">
                    {ampName(p.name)}
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {p.mote ? "Comes built" : `${p.fire?.trigger ?? ""} prism`}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="strongest-heading" className="hud mt-8 p-4">
        <h2 id="strongest-heading" className="hud-title">
          Strongest Amps by damage over time
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Both fires together, counting recharging, without enemies, with the best brace and pair of
          Amp arcanes at max rank for each prism. No Focus school is counted.
        </p>
        <ol className="mt-3 space-y-2 text-sm">
          {strongest.map((r) => (
            <li key={r.prismId} className="flex flex-wrap items-baseline justify-between gap-2">
              <Link href={`/builder/amp/${r.prismId}`} className="text-cyan-200 hover:underline">
                {partName(r.prismId)}, {partName(r.configuration.amp?.scaffold)},{" "}
                {partName(r.configuration.amp?.brace)}
              </Link>
              <span className="text-slate-400">
                {arcaneNames(r)} ·{" "}
                <span className="text-slate-100 tabular-nums">{number.format(r.score)}</span> a
                second
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="focus-heading" className="mt-8">
        <h2
          id="focus-heading"
          className="font-display text-2xl font-semibold tracking-wide text-slate-100 uppercase"
        >
          Focus schools
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {focusSchools.map((s) => (
            <li key={s.id} className="hud p-3">
              <span className="block font-display text-lg font-semibold text-slate-100">
                {s.name}
              </span>
              <span className="block text-xs text-slate-400">{s.description}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
