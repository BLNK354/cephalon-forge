import type { Metadata } from "next";
import { getAbility, warframes } from "@cephalon-forge/game-data";
import { DataSourceNote } from "@/components/shared/DataSourceNote";
import { WarframeCatalog, type WarframeSummary } from "@/components/warframes/WarframeCatalog";

export const metadata: Metadata = {
  title: "Warframes",
  description: "Browse every playable Warframe with base stats, abilities and polarities.",
};

export default function WarframesPage() {
  // Send only what the list needs to the browser, not the full catalog.
  const summaries: WarframeSummary[] = warframes.map((w) => ({
    id: w.id,
    name: w.name,
    familyName: w.familyName,
    variant: w.variant,
    abilityNames: w.abilityIds.map((id) => getAbility(id)?.name ?? id),
  }));

  return (
    <div className="arsenal mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50 uppercase">
        Warframes
      </h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Every playable Warframe in the current data release. Pick one to see its base stats,
        abilities and pre-installed polarities.
      </p>
      <div className="mt-8">
        <WarframeCatalog warframes={summaries} />
      </div>
      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
