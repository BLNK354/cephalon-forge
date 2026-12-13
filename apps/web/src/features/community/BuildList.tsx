import Link from "next/link";
import { calculateBuild } from "@cephalon-forge/build-engine";
import { getWarframe, manifest } from "@cephalon-forge/game-data";
import { BUILD_CONTENT, BUILD_GOALS } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { engineCatalog } from "@/lib/engineCatalog";
import type { SharedBuild } from "@/services/publishedBuild";
import { AuthorLink } from "./AuthorLink";
import { formatDate } from "./dates";
import { likesText } from "./likes";
import { PickedBadge } from "./PickedBadge";

function BuildCard({ shared, showAuthor }: { shared: SharedBuild; showAuthor: boolean }) {
  const { build, authorName } = shared;
  const warframe = getWarframe(build.warframeId);
  if (!warframe) return null;
  const { configuration } = build;
  const result = calculateBuild(
    { warframeId: warframe.id, gameDataVersion: manifest.version, configuration },
    engineCatalog,
  );
  const equipped = result.slots.flatMap((s) => {
    const mod = s.modId ? engineCatalog.mods.get(s.modId) : undefined;
    return mod ? [{ slotId: s.slotId, mod }] : [];
  });

  return (
    <li className="hud group relative flex flex-col p-0 hover:border-cyan-300/60 has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:outline-cyan-300">
      <div className="flex gap-3 p-3 pb-2">
        <GameArt
          folder="warframes"
          id={warframe.id}
          className="h-24 w-20 shrink-0 object-contain object-bottom"
        />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-display text-xl leading-tight font-semibold break-words text-slate-50 group-hover:text-cyan-200">
            {/* The whole card opens the build; the author's name stays its own link. */}
            <Link
              href={`/community/${build.id}`}
              prefetch={false}
              className="outline-none after:absolute after:inset-0"
            >
              {build.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-slate-300">
            {warframe.name}
            {build.picked && <PickedBadge />}
          </p>
          {showAuthor && (
            <p className="relative z-10 mt-0.5 w-fit text-sm text-slate-400">
              by <AuthorLink name={authorName} />
            </p>
          )}
        </div>
      </div>
      {equipped.length > 0 && (
        <ul className="grid grid-cols-10 gap-1 px-3" aria-label="Mods">
          {equipped.slice(0, 10).map(({ slotId, mod }) => (
            <li
              key={slotId}
              title={mod.name}
              className="h-10 overflow-hidden rounded-sm bg-slate-800"
            >
              <GameArt folder="mods" id={mod.id} className="h-full w-full object-cover" />
              <span className="sr-only">{mod.name}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 p-3 text-xs text-slate-300">
        <span>{BUILD_GOALS[build.goal]}</span>
        <span>{BUILD_CONTENT[build.content]}</span>
        <span>{result.forma.total} Forma</span>
        {build.likeCount > 0 && (
          <span className="text-rose-200">
            <span aria-hidden>♥ {build.likeCount}</span>
            <span className="sr-only">{likesText(build.likeCount)}</span>
          </span>
        )}
        <span className="ml-auto text-slate-400">{formatDate(build.updatedAt)}</span>
      </p>
    </li>
  );
}

export function BuildList(props: { builds: SharedBuild[]; showAuthor?: boolean }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {props.builds.map((s) => (
        <BuildCard key={s.build.id} shared={s} showAuthor={props.showAuthor ?? true} />
      ))}
    </ul>
  );
}
