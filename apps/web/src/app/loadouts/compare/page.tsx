import type { Metadata } from "next";
import { Suspense } from "react";
import { CompareLoadouts } from "@/features/loadouts/CompareLoadouts";
import { loadoutItemNames } from "@/features/loadouts/itemNames";

export const metadata: Metadata = { title: "Compare loadouts", robots: { index: false } };

export default function CompareLoadoutsPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">Compare loadouts</h1>
      <p className="mt-2 max-w-prose text-sm text-slate-400">
        Two of your loadouts, slot by slot, with each weapon&apos;s damage and each loadout&apos;s
        notes.
      </p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-slate-400">Loading…</p>}>
          <CompareLoadouts names={loadoutItemNames()} />
        </Suspense>
      </div>
    </div>
  );
}
