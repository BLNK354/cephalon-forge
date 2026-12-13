import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getAbility,
  getSpecificMods,
  getVariants,
  getWarframe,
  warframes,
} from "@cephalon-forge/game-data";
import { DataSourceNote } from "@/components/shared/DataSourceNote";
import { FrameScene } from "@/components/game/FrameScene";
import { GameText } from "@/components/shared/GameText";
import { VARIANT_LABEL } from "@/components/warframes/labels";

export function generateStaticParams() {
  return warframes.map((w) => ({ id: w.id }));
}

export async function generateMetadata(props: PageProps<"/warframes/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const warframe = getWarframe(id);
  return warframe
    ? { title: warframe.name, description: warframe.description }
    : { title: "Warframe not found" };
}

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function PolarityList({ values }: { values: string[] }) {
  if (!values.length) return <span className="text-slate-500">None listed</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {values.map((p, i) => (
        <span
          key={`${p}-${i}`}
          className="rounded border border-slate-700 px-2 py-0.5 font-mono text-xs text-slate-200"
        >
          {titleCase(p)}
        </span>
      ))}
    </span>
  );
}

/**
 * The shell renders instantly on navigation; everything that depends on the
 * URL param streams in behind Suspense (Next 16 instant navigation).
 */
export default function WarframePage(props: PageProps<"/warframes/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <WarframeDetail params={props.params} />
    </Suspense>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-10" aria-busy="true">
      <p className="text-sm text-slate-400">Warframes</p>
      <div className="mt-4 h-10 w-64 animate-pulse rounded bg-slate-800" />
      <div className="mt-8 h-64 animate-pulse rounded-lg bg-slate-900" />
    </div>
  );
}

async function WarframeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const warframe = getWarframe(id);
  if (!warframe) notFound();

  const variants = getVariants(warframe);
  const specificMods = getSpecificMods(warframe);
  const stats = [
    { label: "Health", value: warframe.baseStats.health },
    { label: "Shields", value: warframe.baseStats.shields },
    { label: "Armor", value: warframe.baseStats.armor },
    { label: "Energy", value: warframe.baseStats.energy },
    { label: "Sprint speed", value: warframe.baseStats.sprintSpeed },
  ];

  return (
    <div className="arsenal mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
        <Link
          href="/warframes"
          className="hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-300"
        >
          Warframes
        </Link>{" "}
        / <span className="text-slate-300">{warframe.name}</span>
      </nav>

      <header className="mt-4 grid items-center gap-6 md:grid-cols-[20rem_minmax(0,1fr)]">
        <FrameScene id={warframe.id} name={warframe.name} className="h-80" />
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-5xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
              {warframe.name}
            </h1>
            <span className="rounded border border-cyan-400/40 px-2 py-0.5 text-xs text-cyan-200">
              {VARIANT_LABEL[warframe.variant]}
            </span>
            {warframe.vaulted && (
              <span className="rounded border border-amber-400/40 px-2 py-0.5 text-xs text-amber-200">
                Vaulted
              </span>
            )}
          </div>
          {warframe.description && (
            <p className="mt-3 max-w-3xl text-slate-300">{warframe.description}</p>
          )}
          {variants.length > 0 && (
            <p className="mt-3 text-sm text-slate-400">
              Other variants:{" "}
              {variants.map((v, i) => (
                <span key={v.id}>
                  {i > 0 && ", "}
                  <Link href={`/warframes/${v.id}`} className="text-cyan-300 hover:underline">
                    {v.name}
                  </Link>
                </span>
              ))}
            </p>
          )}
          <Link
            href={`/builder/${warframe.id}`}
            className="mt-5 inline-flex min-h-11 items-center rounded-md bg-cyan-400 px-5 font-medium text-slate-950 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            Build {warframe.name}
          </Link>
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <section aria-labelledby="stats-heading" className="space-y-6">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
            <h2 id="stats-heading" className="text-sm font-semibold text-slate-200">
              Base stats
            </h2>
            <dl className="mt-3 divide-y divide-slate-800">
              {stats.map((s) => (
                <div key={s.label} className="flex justify-between py-2 text-sm">
                  <dt className="text-slate-400">{s.label}</dt>
                  <dd className="font-mono text-slate-100">{s.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              Values as reported by the data source. Which rank they apply to hasn&apos;t been
              verified yet, so treat them as reference values, not calculated stats.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-sm font-semibold text-slate-200">Pre-installed polarities</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-slate-400">Aura</dt>
                <dd className="mt-1">
                  <PolarityList values={warframe.polarities.aura} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Exilus</dt>
                <dd className="mt-1">
                  <PolarityList
                    values={warframe.polarities.exilus ? [warframe.polarities.exilus] : []}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Mod slots</dt>
                <dd className="mt-1">
                  <PolarityList values={warframe.polarities.normal} />
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              The source doesn&apos;t say which slot each polarity is on.
            </p>
          </div>

          <dl className="space-y-1 text-sm text-slate-400">
            {warframe.masteryRequirement > 0 && (
              <div>
                <dt className="inline">Mastery rank: </dt>
                <dd className="inline text-slate-200">{warframe.masteryRequirement}</dd>
              </div>
            )}
            {warframe.introducedIn && (
              <div>
                <dt className="inline">Introduced: </dt>
                <dd className="inline text-slate-200">{warframe.introducedIn}</dd>
              </div>
            )}
            {warframe.wikiUrl && (
              <div>
                <a
                  href={warframe.wikiUrl}
                  className="text-cyan-300 hover:underline"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Warframe Wiki page ↗
                </a>
              </div>
            )}
          </dl>
        </section>

        <div className="space-y-6">
          {warframe.passiveDescription && (
            <section aria-labelledby="passive-heading">
              <h2 id="passive-heading" className="text-sm font-semibold text-slate-200">
                Passive
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                <GameText text={warframe.passiveDescription} />
              </p>
            </section>
          )}

          <section aria-labelledby="abilities-heading">
            <h2 id="abilities-heading" className="text-sm font-semibold text-slate-200">
              Abilities
            </h2>
            <ol className="mt-3 space-y-3">
              {warframe.abilityIds.map((abilityId, index) => {
                const ability = getAbility(abilityId);
                return (
                  <li
                    key={abilityId}
                    className="rounded-lg border border-slate-800 bg-slate-900/60 p-4"
                  >
                    <p className="font-medium text-slate-100">
                      <span className="mr-2 font-mono text-xs text-cyan-300">{index + 1}</span>
                      {ability?.name ?? abilityId}
                    </p>
                    {ability?.description && (
                      <p className="mt-1 text-sm whitespace-pre-line text-slate-400">
                        <GameText text={ability.description} />
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {specificMods.length > 0 && (
            <section aria-labelledby="mods-heading">
              <h2 id="mods-heading" className="text-sm font-semibold text-slate-200">
                Mods specific to {warframe.familyName}
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {specificMods.map((m) => (
                  <li
                    key={m.id}
                    className="rounded border border-slate-700 px-2 py-1 text-sm text-slate-300"
                  >
                    {m.name}
                    {m.sourceVariant === "pvp" && (
                      <span className="ml-1 text-xs text-slate-500">(Conclave)</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
