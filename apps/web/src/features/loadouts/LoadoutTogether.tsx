"use client";

import { useEffect, useState } from "react";
import type { LoadoutSummary } from "@cephalon-forge/build-engine";
import {
  buildItemId,
  buildKind,
  LOADOUT_SLOTS,
  type LoadoutBuilds,
  type LoadoutSlot,
  type SavedBuild,
} from "@cephalon-forge/shared";
import { LoadoutSummaryPanel } from "./LoadoutSummaryPanel";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready"; summary: LoadoutSummary }
  | { kind: "error" };

/** The chosen builds' mods, as the summary route takes them. */
function piecesOf(builds: LoadoutBuilds, byId: Map<string, SavedBuild>) {
  const pieces: Partial<Record<LoadoutSlot, unknown>> = {};
  for (const slot of LOADOUT_SLOTS) {
    const build = builds[slot] ? byId.get(builds[slot]) : undefined;
    if (build) {
      pieces[slot] = {
        kind: buildKind(build),
        itemId: buildItemId(build),
        configuration: build.configuration,
      };
    }
  }
  return pieces;
}

export type SummaryState = State;

/** The loadout's summary, recalculated on the server whenever the chosen builds change. */
export function useLoadoutSummary(
  builds: LoadoutBuilds,
  byId: Map<string, SavedBuild>,
): SummaryState {
  const body = JSON.stringify({ pieces: piecesOf(builds, byId) });
  const empty = body === JSON.stringify({ pieces: {} });
  // The answer and the request it's for: a newer request shows as loading until it's back.
  const [answer, setAnswer] = useState<{ body: string; summary: LoadoutSummary | null }>();

  useEffect(() => {
    if (empty) return;
    let cancelled = false;
    // A short wait, so quick changes send one request.
    const timer = setTimeout(() => {
      fetch("/api/loadout-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      })
        .then((r) => (r.ok ? (r.json() as Promise<LoadoutSummary>) : Promise.reject(r)))
        .then((summary) => !cancelled && setAnswer({ body, summary }))
        .catch(() => !cancelled && setAnswer({ body, summary: null }));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [body, empty]);

  if (empty) return { kind: "idle" };
  if (answer?.body !== body) return { kind: "loading" };
  return answer.summary ? { kind: "ready", summary: answer.summary } : { kind: "error" };
}

export function LoadoutTogether(props: { builds: LoadoutBuilds; byId: Map<string, SavedBuild> }) {
  const state = useLoadoutSummary(props.builds, props.byId);
  if (state.kind === "idle") return null;
  if (state.kind === "ready") return <LoadoutSummaryPanel summary={state.summary} />;
  return (
    <section aria-label="How the pieces work together" className="hud p-4 text-sm">
      {state.kind === "error" ? (
        <p className="text-rose-300">The pieces couldn&apos;t be worked out. Try again later.</p>
      ) : (
        <p className="text-slate-400">Working out how the pieces fit together…</p>
      )}
    </section>
  );
}
