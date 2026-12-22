"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loadoutReturn, loadoutReturnHref } from "@/features/loadouts/returnTo";

/**
 * Shown in a builder opened from a loadout slot: goes back to the loadout, putting the saved
 * build in the slot.
 */
export function BackToLoadout(props: { buildId: string | null; dirty: boolean }) {
  const from = loadoutReturn(useSearchParams());
  if (!from) return null;
  const { buildId, dirty } = props;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <Link
        href={loadoutReturnHref(from, buildId)}
        className="inline-flex min-h-10 items-center rounded-md border border-amber-200/60 px-3 text-sm text-amber-100 hover:border-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
      >
        {buildId ? "← Back to loadout with this build" : "← Back to loadout"}
      </Link>
      <span className="text-slate-400">
        {!buildId
          ? "Save the build to put it in the loadout."
          : dirty
            ? "Save your changes first, or they won't be kept."
            : "Saved: it goes in the loadout."}
      </span>
    </p>
  );
}
