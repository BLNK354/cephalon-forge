import type { Metadata } from "next";
import { Suspense } from "react";
import { OpenSavedBuild } from "@/features/saved-builds/OpenSavedBuild";

export const metadata: Metadata = { title: "Saved build" };

export default function SavedBuildPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <Suspense fallback={<p className="text-slate-400">Opening build…</p>}>
        <OpenSavedBuild />
      </Suspense>
    </div>
  );
}
