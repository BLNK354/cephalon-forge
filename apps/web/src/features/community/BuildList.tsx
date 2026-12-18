import Link from "next/link";
import { calculateBuild, calculateWeaponBuild } from "@cephalon-forge/build-engine";
import { getWarframe, getWeapon, manifest } from "@cephalon-forge/game-data";
import {
  BUILD_CONTENT,
  GOAL_LABELS,
  isPublishedWeapon,
  RIVEN_MOD_ID,
  type PublishedBuild,
} from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { SLOT_LABEL } from "@/components/weapons/labels";
import { engineCatalog, weaponEngineCatalog } from "@/lib/engineCatalog";
import type { ArtFolder } from "@/lib/gameArt";
import type { SharedBuild } from "@/services/publishedBuild";
import { AuthorLink } from "./AuthorLink";
import { formatDate } from "./dates";
import { likesText } from "./likes";
import { PickedBadge } from "./PickedBadge";

interface CardFacts {
  item: { id: string; name: string };
  /** Under the name: the Warframe, or the weapon and its slot. */
  caption: string;
  folder: ArtFolder;
  modFolder: ArtFolder;
  mods: { slotId: string; mod: { id: string; name: string } }[];
  forma: number;
}

/** Calculates what a card shows. Null when the item is no longer in the game data. */
function cardFacts(build: PublishedBuild): CardFacts | null {
  const { configuration } = build;
  const gameDataVersion = manifest.version;
  if (isPublishedWeapon(build)) {
    const weapon = getWeapon(build.itemId);
    if (!weapon) return null;
    const result = calculateWeaponBuild(
      { weaponId: weapon.id, gameDataVersion, configuration },
      weaponEngineCatalog,
    );
    return {
      item: weapon,
      caption: `${weapon.name} · ${SLOT_LABEL[weapon.slot]}`,
      folder: "weapons",
      modFolder: "weapon-mods",
      mods: result.slots.flatMap((s) => {
        const mod =
          s.modId === RIVEN_MOD_ID
            ? { id: RIVEN_MOD_ID, name: `${weapon.familyName} Riven` }
            : s.modId
              ? weaponEngineCatalog.weaponMods.get(s.modId)
              : undefined;
        return mod ? [{ slotId: s.slotId, mod }] : [];
      }),
      forma: result.forma.total,
    };
  }
  const warframe = getWarframe(build.warframeId);
  if (!warframe) return null;
  const result = calculateBuild(
    { warframeId: warframe.id, gameDataVersion, configuration },
    engineCatalog,
  );
  return {
    item: warframe,
    caption: warframe.name,
    folder: "warframes",
    modFolder: "mods",
    mods: result.slots.flatMap((s) => {
      const mod = s.modId ? engineCatalog.mods.get(s.modId) : undefined;
      return mod ? [{ slotId: s.slotId, mod }] : [];
    }),
    forma: result.forma.total,
  };
}

function BuildCard({ shared, showAuthor }: { shared: SharedBuild; showAuthor: boolean }) {
  const { build, authorName } = shared;
  const facts = cardFacts(build);
  if (!facts) return null;
  const equipped = facts.mods;

  return (
    <li className="hud group relative flex flex-col p-0 hover:border-cyan-300/60 has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:outline-cyan-300">
      <div className="flex gap-3 p-3 pb-2">
        <GameArt
          folder={facts.folder}
          id={facts.item.id}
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
            {facts.caption}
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
              <GameArt
                folder={facts.modFolder}
                id={mod.id}
                className="h-full w-full object-cover"
                fallback={<span className="block h-full w-full bg-violet-900/70" />}
              />
              <span className="sr-only">{mod.name}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 p-3 text-xs text-slate-300">
        <span>{GOAL_LABELS[build.goal]}</span>
        <span>{BUILD_CONTENT[build.content]}</span>
        <span>{facts.forma} Forma</span>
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
