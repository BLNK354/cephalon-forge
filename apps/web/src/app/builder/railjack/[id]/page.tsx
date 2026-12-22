import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getRailjack,
  manifest,
  plexusMods,
  railjackArmaments,
  railjackComponents,
  railjacks,
} from "@cephalon-forge/game-data";
import { RailjackEditor } from "@/components/railjack-builder/RailjackEditor";

export function generateStaticParams() {
  return railjacks.map((r) => ({ id: r.id }));
}

export async function generateMetadata(
  props: PageProps<"/builder/railjack/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  return { title: getRailjack(id) ? "Railjack build" : "Railjack builder" };
}

export default async function RailjackBuilderPage(props: PageProps<"/builder/railjack/[id]">) {
  const { id } = await props.params;
  const railjack = getRailjack(id);
  if (!railjack) notFound();
  return (
    <RailjackEditor
      railjack={railjack}
      mods={plexusMods}
      components={railjackComponents}
      armaments={railjackArmaments}
      gameDataVersion={manifest.version}
    />
  );
}
