import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { calculateBuild, scoreGoals, survivableLevel } from "@cephalon-forge/build-engine";
import { getWarframe, manifest } from "@cephalon-forge/game-data";
import { BUILD_CONTENT, BUILD_GOALS } from "@cephalon-forge/shared";
import { LevelCounter } from "@/components/builder/LevelCounter";
import { ScorePanel } from "@/components/builder/ScorePanel";
import { CoveragePanel, StatsPanel } from "@/components/builder/StatsPanel";
import { CapacityPanel, IssuesPanel } from "@/components/builder/StatusPanels";
import { FrameScene } from "@/components/game/FrameScene";
import { AuthorLink } from "@/features/community/AuthorLink";
import { Comments } from "@/features/community/Comments";
import { formatDate } from "@/features/community/dates";
import { compareHref } from "@/features/compare/compareLink";
import { ModeratorTools } from "@/features/community/ModeratorTools";
import { PickedBadge } from "@/features/community/PickedBadge";
import { SharedBuildActions } from "@/features/community/SharedBuildActions";
import { SharedShards, SharedSlots } from "@/features/community/SharedLoadout";
import { engineCatalog as catalog } from "@/lib/engineCatalog";
import { artUrl } from "@/lib/gameArt";
import { getSharedBuild } from "@/services/publishedBuild";

export async function generateMetadata(props: PageProps<"/community/[id]">): Promise<Metadata> {
  await connection();
  const shared = await getSharedBuild((await props.params).id).catch(() => null);
  const warframe = shared && getWarframe(shared.build.warframeId);
  if (!shared || !warframe) return { title: "Shared build", robots: { index: false } };
  const { build, authorName } = shared;
  const title = `${build.name} · ${warframe.name}`;
  const description =
    build.description.slice(0, 160) ||
    `${BUILD_GOALS[build.goal]} build for ${warframe.name} by ${authorName ?? "a player"}.`;
  const art = artUrl("warframes", warframe.id);
  return {
    title,
    description,
    openGraph: { title, description, ...(art && { images: [art] }) },
    // "Unlisted" also means not in search engines.
    ...(build.visibility === "unlisted" && { robots: { index: false } }),
  };
}

export default function SharedBuildPage(props: PageProps<"/community/[id]">) {
  return (
    <div className="arsenal mx-auto max-w-[90rem] px-4 py-6 sm:px-6">
      <Suspense fallback={<p className="text-slate-400">Loading build…</p>}>
        <SharedBuildView params={props.params} />
      </Suspense>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl py-16">
      <h1 className="text-2xl font-semibold text-slate-50">{title}</h1>
      <p className="mt-3 text-slate-300">{children}</p>
      <Link href="/builder" className="mt-6 inline-block text-cyan-300 underline">
        Start your own build
      </Link>
    </div>
  );
}

async function SharedBuildView({ params }: { params: Promise<{ id: string }> }) {
  // Read only for a real visit: pre-rendering would cut the request off, and the
  // error below would end up in the cached page.
  await connection();
  const { id } = await params;
  let shared;
  try {
    shared = await getSharedBuild(id);
  } catch {
    return (
      <Notice title="This build couldn't be loaded">
        The database didn&apos;t answer. Reload the page in a moment.
      </Notice>
    );
  }
  const warframe = shared && getWarframe(shared.build.warframeId);
  if (!shared || !warframe) {
    return (
      <Notice title="This build isn't shared">
        The link may be wrong, or the author may have stopped sharing it.
      </Notice>
    );
  }

  const { build, authorName } = shared;
  // Credit only while the original is still public. A failure here just hides the credit.
  const source = build.basedOn ? await getSharedBuild(build.basedOn).catch(() => null) : null;
  const original = source?.build.visibility === "public" ? source : null;
  // Always recalculated here, so nothing the author's browser claimed is shown as fact.
  const result = calculateBuild(
    {
      warframeId: warframe.id,
      gameDataVersion: manifest.version,
      configuration: build.configuration,
    },
    catalog,
  );
  const facts: [string, string][] = [
    ["Goal", BUILD_GOALS[build.goal]],
    ["Made for", BUILD_CONTENT[build.content]],
    ["Forma", String(result.forma.total)],
    ["Orokin Reactor", build.configuration.orokinReactor ? "Installed" : "Not installed"],
    ["Updated", formatDate(build.updatedAt)],
    ["Game data", build.gameDataVersion],
  ];

  return (
    <article>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-slate-400">
            <Link href={`/warframes/${warframe.id}`} className="text-cyan-300 hover:underline">
              {warframe.name}
            </Link>{" "}
            build by <AuthorLink name={authorName} />
            {build.visibility === "unlisted" && " · Unlisted"}
            {build.picked && <PickedBadge />}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="min-w-0 font-display text-4xl leading-tight font-semibold tracking-wide break-words text-slate-50">
              {build.name}
            </h1>
            {/* On its own line on phones, so its details stay on the screen. */}
            <div className="max-sm:basis-full">
              <LevelCounter survival={survivableLevel(warframe, result)} />
            </div>
          </div>
          {original && (
            <p className="mt-1 text-sm text-slate-400">
              {build.remix ? "Remix of" : "Based on"}{" "}
              <Link
                href={`/community/${original.build.id}`}
                className="text-cyan-300 hover:underline"
              >
                {original.build.name}
              </Link>{" "}
              by <AuthorLink name={original.authorName} />
              {build.remix && (
                <>
                  {" · "}
                  <Link
                    href={compareHref(original.build.id, build.id)}
                    prefetch={false}
                    className="text-cyan-300 hover:underline"
                  >
                    Compare with the original
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
        <SharedBuildActions
          buildId={build.id}
          authorId={build.authorId}
          warframeId={build.warframeId}
          likeCount={build.likeCount}
          source={{
            request: {
              name: build.name,
              warframeId: build.warframeId,
              gameDataVersion: manifest.version,
              configuration: build.configuration,
            },
            check: { valid: result.valid, errors: result.errors, warnings: result.warnings },
            basedOn: build.visibility === "public" ? build.id : null,
          }}
        />
      </header>
      <ModeratorTools
        buildId={build.id}
        buildName={build.name}
        authorId={build.authorId}
        authorName={authorName}
        picked={build.picked}
        isPublic={build.visibility === "public"}
      />

      {build.gameDataVersion !== manifest.version && (
        <p
          role="note"
          className="mt-4 rounded-lg border border-sky-400/40 px-4 py-3 text-sm text-sky-100"
        >
          Shared with data release {build.gameDataVersion}. The numbers here use the current
          release, {manifest.version}.
        </p>
      )}

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <div className="hud p-0 pb-4">
            <FrameScene id={warframe.id} name={warframe.name} className="h-72" />
            <dl className="relative z-10 grid grid-cols-2 gap-3 px-4 text-sm">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-400">{label}</dt>
                  <dd className="text-slate-100">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <CapacityPanel result={result} />
        </div>
        <div className="space-y-4">
          {build.description && (
            <section aria-labelledby="description-heading" className="hud p-4">
              <h2 id="description-heading" className="hud-title">
                From the author
              </h2>
              <p className="mt-2 max-w-prose text-sm leading-relaxed break-words whitespace-pre-line text-slate-200">
                {build.description}
              </p>
            </section>
          )}
          <SharedSlots result={result} catalog={catalog} />
          <SharedShards result={result} catalog={catalog} />
        </div>
        <div className="space-y-4 lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 xl:col-span-1 xl:block xl:space-y-4">
          <StatsPanel result={result} />
          <ScorePanel key={build.id} {...scoreGoals(result)} initialGoal={build.goal} />
          <IssuesPanel result={result} />
          <CoveragePanel result={result} />
        </div>
      </div>
      <Comments key={build.id} buildId={build.id} buildAuthorId={build.authorId} />
    </article>
  );
}
