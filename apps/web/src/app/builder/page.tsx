import type { Metadata } from "next";
import Link from "next/link";
import { getAbility, warframes } from "@cephalon-forge/game-data";
import { BuildRequest } from "@/components/builder/BuildRequest";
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
    <div className="arsenal mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50 uppercase">
        New build
      </h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Choose a Warframe to open it in the builder,{" "}
        <Link href="/weapons" className="text-cyan-300 hover:underline">
          pick a weapon
        </Link>{" "}
        to build a primary, secondary or melee, or{" "}
        <Link href="/companions" className="text-cyan-300 hover:underline">
          pick a companion
        </Link>
        .
      </p>
      <section aria-label="Describe a build" className="mt-4 max-w-2xl">
        <BuildRequest />
      </section>
      <div className="mt-6">
        <WarframeCatalog warframes={summaries} hrefBase="/builder" carousel />
      </div>
    </div>
  );
}
