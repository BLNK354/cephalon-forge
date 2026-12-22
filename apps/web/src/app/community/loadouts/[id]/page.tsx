import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  calculateArchwingBuild,
  calculateNecramechBuild,
  calculateKDriveBuild,
  calculateAmpBuild,
  calculateRailjackBuild,
  vehicleCatalog,
  calculateBuild,
  calculateCompanionBuild,
  calculateWeaponBuild,
} from "@cephalon-forge/build-engine";
import {
  getArchwing,
  getNecramech,
  getKDrive,
  getAmpPrism,
  getRailjack,
  getCompanion,
  getWarframe,
  getWeapon,
  manifest,
} from "@cephalon-forge/game-data";
import {
  LOADOUT_SLOT_LABELS,
  LOADOUT_SLOTS,
  type LoadoutSlot,
  type PublishedLoadoutPiece,
} from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { AuthorLink } from "@/features/community/AuthorLink";
import { CopyLinkButton } from "@/features/community/CopyLinkButton";
import { formatDate } from "@/features/community/dates";
import {
  SharedArchwingSlots,
  SharedCompanionSlots,
  SharedShards,
  SharedSlots,
  SharedWeaponSlots,
} from "@/features/community/SharedLoadout";
import {
  archwingEngineCatalog,
  necramechEngineCatalog,
  kdriveEngineCatalog,
  ampEngineCatalog,
  railjackEngineCatalog,
  companionEngineCatalog,
  engineCatalog,
  weaponEngineCatalog,
} from "@/lib/engineCatalog";
import { ampName } from "@/features/operator/ampName";
import { SharedAmp } from "@/features/operator/SharedAmp";
import { SharedRailjack } from "@/features/railjack/SharedRailjack";
import { LoadoutSummaryPanel } from "@/features/loadouts/LoadoutSummaryPanel";
import { loadoutSummary } from "@/lib/loadoutSummary";
import { getSharedLoadout } from "@/services/publishedLoadout";

export async function generateMetadata(
  props: PageProps<"/community/loadouts/[id]">,
): Promise<Metadata> {
  await connection();
  const shared = await getSharedLoadout((await props.params).id).catch(() => null);
  // Shared by link only, so never in search engines.
  if (!shared) return { title: "Shared loadout", robots: { index: false } };
  const title = `${shared.loadout.name} · Loadout`;
  const description = `Loadout by ${shared.authorName ?? "a player"}.`;
  return { title, description, openGraph: { title, description }, robots: { index: false } };
}

export default function SharedLoadoutPage(props: PageProps<"/community/loadouts/[id]">) {
  return (
    <div className="arsenal mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Suspense fallback={<p className="text-slate-400">Loading loadout…</p>}>
        <SharedLoadoutView params={props.params} />
      </Suspense>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl py-16">
      <h1 className="text-2xl font-semibold text-slate-50">{title}</h1>
      <p className="mt-3 text-slate-300">{children}</p>
      <Link href="/loadouts" className="mt-6 inline-block text-cyan-300 underline">
        Make your own loadout
      </Link>
    </div>
  );
}

async function SharedLoadoutView({ params }: { params: Promise<{ id: string }> }) {
  // Read only for a real visit, as on the shared build page.
  await connection();
  const { id } = await params;
  let shared;
  try {
    shared = await getSharedLoadout(id);
  } catch {
    return (
      <Notice title="This loadout couldn't be loaded">
        The database didn&apos;t answer. Reload the page in a moment.
      </Notice>
    );
  }
  if (!shared) {
    return (
      <Notice title="This loadout isn't shared">
        The link may be wrong, or the author may have stopped sharing it.
      </Notice>
    );
  }
  const { loadout, authorName } = shared;
  const slots = LOADOUT_SLOTS.filter((slot) => loadout.pieces[slot]);
  return (
    <article>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-slate-400">
            Loadout by <AuthorLink name={authorName} /> · Shared {formatDate(loadout.updatedAt)}
          </p>
          <h1 className="mt-1 font-display text-4xl leading-tight font-semibold tracking-wide break-words text-slate-50">
            {loadout.name}
          </h1>
        </div>
        <CopyLinkButton path={`/community/loadouts/${loadout.id}`} />
      </header>
      <p className="mt-2 max-w-prose text-sm text-slate-400">
        Each build is shown as it was when the loadout was shared. The numbers use the current data
        release, {manifest.version}.
      </p>
      <div className="mt-6 space-y-6">
        <LoadoutSummaryPanel summary={loadoutSummary(loadout.pieces)} />
        {slots.map((slot) => (
          <Piece key={slot} slot={slot} piece={loadout.pieces[slot]!} />
        ))}
      </div>
    </article>
  );
}

/** One build of the loadout, recalculated here so nothing the author's browser claimed is shown. */
function Piece({ slot, piece }: { slot: LoadoutSlot; piece: PublishedLoadoutPiece }) {
  const view = pieceView(slot, piece);
  const headingId = `piece-${slot}`;
  return (
    <section aria-labelledby={headingId} className="hud p-4">
      <div className="flex flex-wrap items-center gap-4">
        <GameArt
          folder={view.folder}
          id={piece.itemId}
          className="h-20 w-20 object-contain object-bottom"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs tracking-wide text-slate-400 uppercase">
            {LOADOUT_SLOT_LABELS[slot]}
          </p>
          <h2 id={headingId} className="truncate text-xl font-semibold text-slate-50">
            {piece.name}
          </h2>
          <p className="text-sm text-slate-300">
            {view.itemName ?? "Not in the current game data"}
            {view.forma !== null && ` · ${view.forma} Forma`}
            {piece.gameDataVersion !== manifest.version && (
              <span className="text-sky-300"> · Made with data {piece.gameDataVersion}</span>
            )}
          </p>
        </div>
      </div>
      {view.body && <div className="mt-4 space-y-4">{view.body}</div>}
    </section>
  );
}

function pieceView(
  slot: LoadoutSlot,
  piece: PublishedLoadoutPiece,
): {
  folder:
    | "warframes"
    | "weapons"
    | "companions"
    | "archwings"
    | "necramechs"
    | "kdrives"
    | "amp-parts"
    | "railjacks";
  itemName: string | undefined;
  forma: number | null;
  body: React.ReactNode;
} {
  const base = { gameDataVersion: manifest.version, configuration: piece.configuration };
  if (piece.kind === "warframe") {
    const warframe = getWarframe(piece.itemId);
    if (!warframe) return { folder: "warframes", itemName: undefined, forma: null, body: null };
    const result = calculateBuild({ warframeId: warframe.id, ...base }, engineCatalog);
    return {
      folder: "warframes",
      itemName: warframe.name,
      forma: result.forma.total,
      body: (
        <>
          <SharedSlots result={result} catalog={engineCatalog} />
          <SharedShards result={result} catalog={engineCatalog} />
        </>
      ),
    };
  }
  if (piece.kind === "companion") {
    const companion = getCompanion(piece.itemId);
    if (!companion) return { folder: "companions", itemName: undefined, forma: null, body: null };
    const result = calculateCompanionBuild(
      { companionId: companion.id, ...base },
      companionEngineCatalog,
    );
    return {
      folder: "companions",
      itemName: companion.name,
      forma: result.forma.total,
      body: <SharedCompanionSlots result={result} catalog={companionEngineCatalog} />,
    };
  }
  if (piece.kind === "archwing") {
    const archwing = getArchwing(piece.itemId);
    if (!archwing) return { folder: "archwings", itemName: undefined, forma: null, body: null };
    const result = calculateArchwingBuild(
      { archwingId: archwing.id, ...base },
      archwingEngineCatalog,
    );
    return {
      folder: "archwings",
      itemName: archwing.name,
      forma: result.forma.total,
      body: (
        <SharedArchwingSlots
          result={result}
          catalog={vehicleCatalog("archwing", archwingEngineCatalog)}
        />
      ),
    };
  }
  if (piece.kind === "necramech") {
    const necramech = getNecramech(piece.itemId);
    if (!necramech) return { folder: "necramechs", itemName: undefined, forma: null, body: null };
    const result = calculateNecramechBuild(
      { necramechId: necramech.id, ...base },
      necramechEngineCatalog,
    );
    return {
      folder: "necramechs",
      itemName: necramech.name,
      forma: result.forma.total,
      body: (
        <SharedArchwingSlots
          result={result}
          catalog={vehicleCatalog("necramech", necramechEngineCatalog)}
        />
      ),
    };
  }
  if (piece.kind === "k-drive") {
    const kdrive = getKDrive(piece.itemId);
    if (!kdrive) return { folder: "kdrives", itemName: undefined, forma: null, body: null };
    const result = calculateKDriveBuild({ kdriveId: kdrive.id, ...base }, kdriveEngineCatalog);
    return {
      folder: "kdrives",
      itemName: kdrive.name,
      forma: result.forma.total,
      body: (
        <SharedArchwingSlots
          result={result}
          catalog={vehicleCatalog("k-drive", kdriveEngineCatalog)}
        />
      ),
    };
  }
  if (piece.kind === "amp") {
    const prism = getAmpPrism(piece.itemId);
    if (!prism) return { folder: "amp-parts", itemName: undefined, forma: null, body: null };
    const result = calculateAmpBuild(
      { prismId: prism.id, configuration: piece.configuration },
      ampEngineCatalog,
    );
    return {
      folder: "amp-parts",
      itemName: ampName(prism.name),
      forma: null,
      body: <SharedAmp result={result} />,
    };
  }
  if (piece.kind === "railjack") {
    const railjack = getRailjack(piece.itemId);
    const folder = "railjacks";
    if (!railjack) return { folder, itemName: undefined, forma: null, body: null };
    const result = calculateRailjackBuild(
      { railjackId: railjack.id, configuration: piece.configuration },
      railjackEngineCatalog,
    );
    return {
      folder,
      itemName: railjack.name,
      forma: result.forma.total,
      body: <SharedRailjack result={result} />,
    };
  }
  const weapon = getWeapon(piece.itemId);
  if (!weapon) return { folder: "weapons", itemName: undefined, forma: null, body: null };
  // An arch-gun in the heavy weapon slot uses its heavy weapon stats.
  const result = calculateWeaponBuild(
    { weaponId: weapon.id, ...base, heavyWeapon: slot === "heavyWeapon" },
    weaponEngineCatalog,
  );
  return {
    folder: "weapons",
    itemName: weapon.name,
    forma: result.forma.total,
    body: <SharedWeaponSlots weapon={weapon} result={result} catalog={weaponEngineCatalog} />,
  };
}
