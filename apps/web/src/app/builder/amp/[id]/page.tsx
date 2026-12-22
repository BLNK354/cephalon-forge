import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ampParts,
  focusSchools,
  getAmpPrism,
  manifest,
  operatorArcanes,
} from "@cephalon-forge/game-data";
import { AmpEditor } from "@/components/amp-builder/AmpEditor";
import { ampName } from "@/features/operator/ampName";

export function generateStaticParams() {
  return ampParts.filter((p) => p.part === "prism").map((p) => ({ id: p.id }));
}

export async function generateMetadata(props: PageProps<"/builder/amp/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const prism = getAmpPrism(id);
  return { title: prism ? `${ampName(prism.name)} build` : "Amp builder" };
}

export default async function AmpBuilderPage(props: PageProps<"/builder/amp/[id]">) {
  const { id } = await props.params;
  const prism = getAmpPrism(id);
  if (!prism) notFound();
  return (
    <AmpEditor
      prism={prism}
      parts={ampParts}
      arcanes={operatorArcanes}
      schools={focusSchools}
      gameDataVersion={manifest.version}
    />
  );
}
