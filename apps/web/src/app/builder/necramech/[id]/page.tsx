import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { playerMods, vehicleSlotProblem } from "@cephalon-forge/build-engine";
import {
  getModsForNecramech,
  getNecramech,
  manifest,
  necramechs,
  weapons,
} from "@cephalon-forge/game-data";
import { ArchwingEditor, type ArchWeaponLink } from "@/components/archwing-builder/ArchwingEditor";

export function generateStaticParams() {
  return necramechs.map((n) => ({ id: n.id }));
}

export async function generateMetadata(
  props: PageProps<"/builder/necramech/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const necramech = getNecramech(id);
  return { title: necramech ? `${necramech.name} build` : "Necramech builder" };
}

/** A Necramech carries an arch-gun only. */
const archGuns: ArchWeaponLink[] = weapons.flatMap((w) =>
  w.slot === "arch-gun" ? [{ id: w.id, name: w.name, slot: w.slot }] : [],
);

export default function NecramechBuilderPage(props: PageProps<"/builder/necramech/[id]">) {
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
  const necramech = getNecramech(id);
  if (!necramech) notFound();
  const mods = playerMods(getModsForNecramech(necramech)).filter(
    (m) => vehicleSlotProblem("necramech", m, necramech) === null,
  );
  return (
    <ArchwingEditor
      kind="necramech"
      archwing={necramech}
      mods={mods}
      weapons={archGuns}
      gameDataVersion={manifest.version}
    />
  );
}
