import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { archwingSlotProblem, playerMods } from "@cephalon-forge/build-engine";
import {
  archwings,
  getArchwing,
  getModsForArchwing,
  manifest,
  weapons,
} from "@cephalon-forge/game-data";
import { ArchwingEditor, type ArchWeaponLink } from "@/components/archwing-builder/ArchwingEditor";

export function generateStaticParams() {
  return archwings.map((a) => ({ id: a.id }));
}

export async function generateMetadata(
  props: PageProps<"/builder/archwing/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const archwing = getArchwing(id);
  return { title: archwing ? `${archwing.name} build` : "Archwing builder" };
}

const archWeapons: ArchWeaponLink[] = weapons.flatMap((w) =>
  w.slot === "arch-gun" || w.slot === "arch-melee"
    ? [{ id: w.id, name: w.name, slot: w.slot }]
    : [],
);

export default function ArchwingBuilderPage(props: PageProps<"/builder/archwing/[id]">) {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-6xl px-6 py-10 text-slate-400">Loading builder…</div>}
    >
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const archwing = getArchwing(id);
  if (!archwing) notFound();
  const mods = playerMods(getModsForArchwing(archwing)).filter(
    (m) => archwingSlotProblem(m, archwing) === null,
  );
  return (
    <ArchwingEditor
      archwing={archwing}
      mods={mods}
      weapons={archWeapons}
      gameDataVersion={manifest.version}
    />
  );
}
