import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BuildList } from "@/features/community/BuildList";
import { Pager } from "@/features/community/Pager";
import { getPlayer, listPlayerBuilds } from "@/services/publishedBuild";

type Props = PageProps<"/players/[name]">;

export async function generateMetadata(props: Props): Promise<Metadata> {
  await connection();
  const player = await getPlayer((await props.params).name).catch(() => null);
  if (!player) return { title: "Player", robots: { index: false } };
  return {
    title: `${player.displayName}'s builds`,
    description: `Warframe builds shared by ${player.displayName}.`,
  };
}

export default function PlayerPage(props: Props) {
  return (
    <div className="arsenal mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/community" className="text-sm text-cyan-300 hover:underline">
        Community builds
      </Link>
      <Suspense fallback={<p className="mt-4 text-slate-400">Loading builds…</p>}>
        <PlayerBuilds params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const heading = "mt-2 font-display text-4xl font-semibold tracking-wide break-words text-slate-50";

async function load(name: string, after: string | undefined) {
  const player = await getPlayer(name);
  return player && { player, page: await listPlayerBuilds(player.uid, after) };
}

async function PlayerBuilds({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  await connection();
  const { name } = await params;
  const { after: cursor } = await searchParams;
  const after = typeof cursor === "string" ? cursor : undefined;
  const found = await load(name, after).catch((err: unknown) => {
    console.error("Loading a player's builds failed:", err);
    return undefined;
  });

  if (found === undefined) {
    return (
      <p role="alert" className="mt-4 text-rose-200">
        The builds couldn&apos;t be loaded. Reload the page in a moment.
      </p>
    );
  }
  if (!found) {
    return (
      <>
        <h1 className={heading}>Player not found</h1>
        <p className="mt-3 text-slate-300">
          The name may be misspelled, or the player may have changed it.
        </p>
      </>
    );
  }
  const { player, page } = found;
  const href = `/players/${player.displayName}`;
  return (
    <>
      <h1 className={heading}>{player.displayName}</h1>
      <p className="mt-1 mb-6 text-sm text-slate-300">Public builds, recently updated first</p>
      {page.builds.length > 0 ? (
        <BuildList builds={page.builds} showAuthor={false} />
      ) : (
        <p className="text-slate-300">No public builds right now.</p>
      )}
      <Pager first={after ? href : null} next={page.next ? `${href}?after=${page.next}` : null} />
    </>
  );
}
