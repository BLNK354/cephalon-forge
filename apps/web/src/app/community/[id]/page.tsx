import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  calculateBuild,
  calculateWeaponBuild,
  scoreGoals,
  scoreWeaponGoals,
  survivableLevel,
} from "@cephalon-forge/build-engine";
import { getWarframe, getWeapon, manifest } from "@cephalon-forge/game-data";
import {
  BUILD_CONTENT,
  GOAL_LABELS,
  isPublishedWeapon,
  publishedItemId,
  publishedKind,
  WEAPON_GOALS,
  type PublishedWarframeBuild,
  type PublishedWeaponBuild,
  type Warframe,
  type Weapon,
} from "@cephalon-forge/shared";
import { LevelCounter } from "@/components/builder/LevelCounter";
import { ScorePanel } from "@/components/builder/ScorePanel";
import { CoveragePanel, StatsPanel } from "@/components/builder/StatsPanel";
import { CapacityPanel, IssuesPanel } from "@/components/builder/StatusPanels";
import { FrameScene } from "@/components/game/FrameScene";
import { GameArt } from "@/components/game/GameArt";
import { SLOT_LABEL, TYPE_LABEL } from "@/components/weapons/labels";
import { DamageNumbersPanel, WeaponStatsPanel } from "@/components/weapon-builder/WeaponStatsPanel";
import { AuthorLink } from "@/features/community/AuthorLink";
import { Comments } from "@/features/community/Comments";
import { formatDate } from "@/features/community/dates";
import { compareHref } from "@/features/compare/compareLink";
import { ModeratorTools } from "@/features/community/ModeratorTools";
import { PickedBadge } from "@/features/community/PickedBadge";
import { artFolderFor, itemPagePath } from "@/features/community/items";
import { SharedBuildActions } from "@/features/community/SharedBuildActions";
import type { CopySource } from "@/features/community/CopyBuildButton";
import { SharedShards, SharedSlots, SharedWeaponSlots } from "@/features/community/SharedLoadout";
import { engineCatalog as catalog, weaponEngineCatalog } from "@/lib/engineCatalog";
import { artUrl } from "@/lib/gameArt";
import { getSharedBuild, type SharedBuild } from "@/services/publishedBuild";

/** The Warframe or weapon a shared build is for, if it's still in the game data. */
function itemOf(build: SharedBuild["build"]): Warframe | Weapon | undefined {
  return isPublishedWeapon(build) ? getWeapon(build.itemId) : getWarframe(build.warframeId);
}

export async function generateMetadata(props: PageProps<"/community/[id]">): Promise<Metadata> {
  await connection();
  const shared = await getSharedBuild((await props.params).id).catch(() => null);
  const item = shared && itemOf(shared.build);
  if (!shared || !item) return { title: "Shared build", robots: { index: false } };
  const { build, authorName } = shared;
  const title = `${build.name} · ${item.name}`;
  const description =
    build.description.slice(0, 160) ||
    `${GOAL_LABELS[build.goal]} build for ${item.name} by ${authorName ?? "a player"}.`;
  const art = artUrl(artFolderFor(publishedKind(build)), item.id);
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
  const item = shared && itemOf(shared.build);
  if (!shared || !item) {
    return (
      <Notice title="This build isn't shared">
        The link may be wrong, or the author may have stopped sharing it.
      </Notice>
    );
  }

  // Credit only while the original is still public. A failure here just hides the credit.
  const { build } = shared;
  const source = build.basedOn ? await getSharedBuild(build.basedOn).catch(() => null) : null;
  const original = source?.build.visibility === "public" ? source : null;
  const view = isPublishedWeapon(build)
    ? weaponView(build, item as Weapon)
    : warframeView(build as PublishedWarframeBuild, item as Warframe);

  return (
    <article>
      <SharedHeader
        shared={shared}
        itemName={item.name}
        original={original}
        extra={view.extra}
        source={view.source}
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
      {view.body}
      <Comments key={build.id} buildId={build.id} buildAuthorId={build.authorId} />
    </article>
  );
}

/** Name, author, credit and what can be done with the build. */
function SharedHeader(props: {
  shared: SharedBuild;
  itemName: string;
  original: SharedBuild | null;
  extra: React.ReactNode;
  source: CopySource;
}) {
  const { shared, original } = props;
  const { build, authorName } = shared;
  const kind = publishedKind(build);
  const itemId = publishedItemId(build);
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-slate-400">
            <Link href={itemPagePath(kind, itemId)} className="text-cyan-300 hover:underline">
              {props.itemName}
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
            {props.extra && <div className="max-sm:basis-full">{props.extra}</div>}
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
          kind={kind}
          itemId={itemId}
          likeCount={build.likeCount}
          source={props.source}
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
    </>
  );
}

interface View {
  /** Shown next to the name. */
  extra: React.ReactNode;
  source: CopySource;
  body: React.ReactNode;
}

function Facts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="relative z-10 grid grid-cols-2 gap-3 px-4 text-sm">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-slate-400">{label}</dt>
          <dd className="text-slate-100">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Description({ text }: { text: string }) {
  if (!text) return null;
  return (
    <section aria-labelledby="description-heading" className="hud p-4">
      <h2 id="description-heading" className="hud-title">
        From the author
      </h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed break-words whitespace-pre-line text-slate-200">
        {text}
      </p>
    </section>
  );
}

function warframeView(build: PublishedWarframeBuild, warframe: Warframe): View {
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
    ["Goal", GOAL_LABELS[build.goal]],
    ["Made for", BUILD_CONTENT[build.content]],
    ["Forma", String(result.forma.total)],
    ["Orokin Reactor", build.configuration.orokinReactor ? "Installed" : "Not installed"],
    ["Updated", formatDate(build.updatedAt)],
    ["Game data", build.gameDataVersion],
  ];
  return {
    extra: <LevelCounter survival={survivableLevel(warframe, result)} />,
    source: {
      kind: "warframe",
      request: {
        name: build.name,
        warframeId: build.warframeId,
        gameDataVersion: manifest.version,
        configuration: build.configuration,
      },
      check: { valid: result.valid, errors: result.errors, warnings: result.warnings },
      basedOn: build.visibility === "public" ? build.id : null,
    },
    body: (
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <div className="hud p-0 pb-4">
            <FrameScene id={warframe.id} name={warframe.name} className="h-72" />
            <Facts facts={facts} />
          </div>
          <CapacityPanel result={result} />
        </div>
        <div className="space-y-4">
          <Description text={build.description} />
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
    ),
  };
}

function weaponView(build: PublishedWeaponBuild, weapon: Weapon): View {
  const input = {
    weaponId: weapon.id,
    gameDataVersion: manifest.version,
    configuration: build.configuration,
  };
  // Always recalculated here, so nothing the author's browser claimed is shown as fact.
  const result = calculateWeaponBuild(input, weaponEngineCatalog);
  const scores = scoreWeaponGoals(input, weaponEngineCatalog);
  const { capacity } = result;
  const facts: [string, string][] = [
    ["Goal", GOAL_LABELS[build.goal]],
    ["Made for", BUILD_CONTENT[build.content]],
    ["Forma", String(result.forma.total)],
    ["Orokin Catalyst", build.configuration.orokinReactor ? "Installed" : "Not installed"],
    ["Capacity left", `${capacity.remaining} of ${capacity.maximum}`],
    ["Updated", formatDate(build.updatedAt)],
    ["Game data", build.gameDataVersion],
  ];
  return {
    extra: null,
    source: {
      kind: "weapon",
      request: {
        name: build.name,
        kind: build.kind,
        itemId: build.itemId,
        gameDataVersion: manifest.version,
        configuration: build.configuration,
      },
      check: { valid: result.valid, errors: result.errors, warnings: result.warnings },
      basedOn: build.visibility === "public" ? build.id : null,
    },
    body: (
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <div className="hud p-0 pb-4">
            <GameArt
              folder="weapons"
              id={weapon.id}
              eager
              className="h-56 w-full object-contain p-4"
            />
            <p className="mb-3 text-center text-sm text-slate-400">
              {SLOT_LABEL[weapon.slot]} · {TYPE_LABEL[weapon.type]}
            </p>
            <Facts facts={facts} />
          </div>
          <WeaponStatsPanel result={result} />
        </div>
        <div className="space-y-4">
          <Description text={build.description} />
          <SharedWeaponSlots weapon={weapon} result={result} catalog={weaponEngineCatalog} />
        </div>
        <div className="space-y-4 lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 xl:col-span-1 xl:block xl:space-y-4">
          <DamageNumbersPanel result={result} />
          {scores && <WeaponScores scores={scores.scores} goal={build.goal} combo={scores.combo} />}
          <IssuesPanel result={result} />
          <CoveragePanel result={result} />
        </div>
      </div>
    ),
  };
}

/** Every goal's score, the author's goal first. */
function WeaponScores(props: {
  scores: { goal: keyof typeof WEAPON_GOALS; score: number }[];
  goal: keyof typeof WEAPON_GOALS;
  combo: number | null;
}) {
  const sorted = [...props.scores].sort(
    (a, b) => Number(b.goal === props.goal) - Number(a.goal === props.goal),
  );
  return (
    <section aria-labelledby="weapon-scores-heading" className="hud p-4">
      <h2 id="weapon-scores-heading" className="hud-title">
        Goal scores
      </h2>
      <dl className="mt-3 divide-y divide-slate-800/80">
        {sorted.map((s) => (
          <div key={s.goal} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <dt className={s.goal === props.goal ? "font-medium text-slate-50" : "text-slate-300"}>
              {WEAPON_GOALS[s.goal]}
              {s.goal === props.goal && (
                <span className="ml-2 text-xs text-slate-400">the author&apos;s goal</span>
              )}
            </dt>
            <dd className="font-mono text-slate-100">{s.score} / 100</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-slate-500">
        Out of 100, from the calculated numbers against the unmodded weapon
        {props.combo !== null && `, with a ${props.combo}× combo`}. A guide, not a ranking.
      </p>
    </section>
  );
}
