import type { Metadata } from "next";
import { Suspense } from "react";
import { warframes, weapons } from "@cephalon-forge/game-data";
import { CompareView } from "@/features/compare/CompareView";

export const metadata: Metadata = {
  title: "Compare builds",
  description: "Put two Warframe or weapon builds side by side: stats, mods, capacity and Forma.",
};

export default function ComparePage() {
  const itemNames = Object.fromEntries([...warframes, ...weapons].map((w) => [w.id, w.name]));
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">Compare builds</h1>
      <p className="mt-2 text-sm text-slate-400">
        Two builds side by side: yours, or ones players shared.
      </p>
      <Suspense fallback={<p className="mt-6 text-slate-400">Loading…</p>}>
        <CompareView itemNames={itemNames} />
      </Suspense>
    </div>
  );
}
