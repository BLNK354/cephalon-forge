import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { playerMods, vehicleSlotProblem } from "@cephalon-forge/build-engine";
import {
  getKDrive,
  getModsForKDrive,
  kdriveParts,
  kdrives,
  manifest,
} from "@cephalon-forge/game-data";
import { ArchwingEditor } from "@/components/archwing-builder/ArchwingEditor";

export function generateStaticParams() {
  return kdrives.map((k) => ({ id: k.id }));
}

export async function generateMetadata(
  props: PageProps<"/builder/k-drive/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const kdrive = getKDrive(id);
  return { title: kdrive ? `${kdrive.name} K-Drive build` : "K-Drive builder" };
}

export default function KDriveBuilderPage(props: PageProps<"/builder/k-drive/[id]">) {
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
  const kdrive = getKDrive(id);
  if (!kdrive) notFound();
  const mods = playerMods(getModsForKDrive(kdrive)).filter(
    (m) => vehicleSlotProblem("k-drive", m, kdrive) === null,
  );
  return (
    <ArchwingEditor
      kind="k-drive"
      archwing={kdrive}
      mods={mods}
      weapons={[]}
      parts={kdriveParts}
      gameDataVersion={manifest.version}
    />
  );
}
