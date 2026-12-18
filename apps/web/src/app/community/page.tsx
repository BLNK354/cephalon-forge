import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { warframes } from "@cephalon-forge/game-data";
import { BuildList } from "@/features/community/BuildList";
import { FilterForm } from "@/features/community/FilterForm";
import { communityHref, readFilters } from "@/features/community/filters";
import { Pager } from "@/features/community/Pager";
import { primaryButton } from "@/features/community/styles";
import { listCommunityBuilds } from "@/services/publishedBuild";

export const metadata: Metadata = {
  title: "Community builds",
  description:
    "Warframe and weapon builds shared by players, with stats calculated the same way for everyone.",
};

const families = [...new Map(warframes.map((w) => [w.familyId, w.familyName]))]
  .map(([id, name]) => ({ id, name }))
  .sort((a, b) => a.name.localeCompare(b.name));
const familyIds = new Set(families.map((f) => f.id));

export default function CommunityPage(props: PageProps<"/community">) {
  return (
    <div className="arsenal mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50">
            Community builds
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Shared by players. Open one to see its stats or copy it, or{" "}
            <Link href="/compare" className="text-cyan-300 hover:underline">
              compare two builds
            </Link>
            .
          </p>
        </div>
        <Link href="/builds" className={primaryButton}>
          Share one of yours
        </Link>
      </div>
      <Suspense fallback={<p className="mt-6 text-slate-400">Loading builds…</p>}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Results(props: { searchParams: PageProps<"/community">["searchParams"] }) {
  await connection();
  const params = await props.searchParams;
  const filters = readFilters(params, familyIds);
  const after = typeof params.after === "string" ? params.after : undefined;
  const href = communityHref(filters);
  const page = await listCommunityBuilds(filters, after).catch((err: unknown) => {
    console.error("Listing community builds failed:", err);
    return null;
  });

  let empty = "No builds match. Try fewer filters or another word.";
  if (page?.next) empty = "Nothing on this page matches. The next page might have more.";
  else if (after) empty = "That's everything.";
  else if (href === "/community")
    empty = "Nobody has shared a build yet. Yours could be the first.";

  return (
    <>
      <div className="mt-6">
        {/* Keyed by the address, so Back and Clear reset the fields. */}
        <FilterForm key={href} filters={filters} families={families} />
      </div>
      <section aria-labelledby="results-heading" className="mt-6">
        <h2 id="results-heading" className="mb-3 text-sm font-semibold text-slate-300">
          {filters.popular ? "Most liked" : "Recently updated"}
        </h2>
        {!page ? (
          <p role="alert" className="text-rose-200">
            The builds couldn&apos;t be loaded. Reload the page in a moment.
          </p>
        ) : page.builds.length > 0 ? (
          <BuildList builds={page.builds} />
        ) : (
          <p className="text-slate-300">{empty}</p>
        )}
        <Pager
          first={after ? href : null}
          next={page?.next ? communityHref(filters, page.next) : null}
        />
      </section>
    </>
  );
}
