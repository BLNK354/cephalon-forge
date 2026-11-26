import type { Metadata } from "next";
import { getAbility, warframes } from "@cephalon-forge/game-data";
import { WarframeCatalog, type WarframeSummary } from "@/components/warframes/WarframeCatalog";

export const metadata: Metadata = {
  title: "Builder",
  description: "Pick a Warframe to start a build.",
};

export default function BuilderIndexPage() {
  const summaries: WarframeSummary[] = warframes.map((w) => ({
    id: w.id,
    name: w.name,
    familyName: w.familyName,
    variant: w.variant,
    abilityNames: w.abilityIds.map((id) => getAbility(id)?.name ?? id),
  }));

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">New build</h1>
      <p className="mt-2 max-w-2xl text-slate-400">Choose a Warframe to open it in the builder.</p>
      <div className="mt-8">
        <WarframeCatalog warframes={summaries} hrefBase="/builder" />
      </div>
    </div>
  );
}
