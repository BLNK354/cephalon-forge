"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { useAuth } from "@/features/authentication/AuthProvider";
import { getMyBuild } from "@/services/builds";
import { useEditor, useEditorStore, useGameDataVersion } from "./EditorContext";

type LoadState = "none" | "loading" | "loaded" | "not-found" | "signed-out" | "error";

/** Outcome of fetching one build id; everything else is derived during render. */
interface FetchResult {
  buildId: string;
  outcome: "not-found" | "error";
}

/**
 * Opens the saved build named in `?build=` and shows notices about it:
 * loading, not found / not yours, and when it was saved with older data or rules.
 */
export function SavedBuildLoader() {
  const buildId = useSearchParams().get("build");
  const router = useRouter();
  const { user, ready } = useAuth();
  const store = useEditorStore();
  const warframeId = useEditor((s) => s.warframe.id);
  const saved = useEditor((s) => s.saved);
  const currentData = useGameDataVersion();
  const [failure, setFailure] = useState<FetchResult | null>(null);

  // Next keeps visited pages in memory, so this editor can come back still holding
  // a saved build. Opened without `?build=`, it must be a new one, or saving would
  // overwrite the old build. Unsaved new builds are kept (e.g. across signing in).
  // Runs only when the page is shown: just after a save, the URL lags behind.
  useLayoutEffect(() => {
    const named = new URLSearchParams(window.location.search).has("build");
    if (!named && store.getState().saved) store.getState().startNew();
  }, [store]);

  // Never leave someone's saved build on screen after they sign out.
  useLayoutEffect(() => {
    if (ready && saved && saved.ownerId !== user?.uid) store.getState().startNew();
  }, [ready, saved, user, store]);

  // The editor already shows this build (just loaded, or just saved).
  const showing = Boolean(buildId) && saved?.buildId === buildId;

  let state: LoadState;
  if (!buildId) state = "none";
  else if (showing) state = "loaded";
  else if (!ready) state = "loading";
  else if (!user) state = "signed-out";
  else if (failure?.buildId === buildId) state = failure.outcome;
  else state = "loading";

  useEffect(() => {
    if (!buildId || showing || !ready || !user) return;
    let cancelled = false;
    getMyBuild(buildId)
      .then((build) => {
        if (cancelled) return;
        if (!build) return setFailure({ buildId, outcome: "not-found" });
        if (build.warframeId !== warframeId) {
          router.replace(`/builder/${build.warframeId}?build=${build.id}`);
          return;
        }
        store.getState().load(build);
      })
      .catch(() => !cancelled && setFailure({ buildId, outcome: "error" }));
    return () => {
      cancelled = true;
    };
  }, [buildId, showing, ready, user, warframeId, store, router]);

  const box = "rounded-lg border px-4 py-3 text-sm";
  if (state === "loading") {
    return (
      <p className={`${box} border-slate-800 text-slate-400`} role="status">
        Loading saved build…
      </p>
    );
  }
  if (state === "signed-out") {
    return (
      <p className={`${box} border-amber-400/40 text-amber-100`}>
        <Link
          href={`/sign-in?next=${encodeURIComponent(`/builder/${warframeId}?build=${buildId}`)}`}
          className="underline"
        >
          Sign in
        </Link>{" "}
        to open this saved build.
      </p>
    );
  }
  if (state === "not-found" || state === "error") {
    return (
      <p className={`${box} border-rose-500/40 text-rose-200`} role="alert">
        {state === "not-found"
          ? "This build doesn't exist or isn't yours. You're editing a new build instead."
          : "The saved build couldn't be loaded. Check your connection and reload."}{" "}
        <Link href="/builds" className="underline">
          My builds
        </Link>
      </p>
    );
  }

  const notes: string[] = [];
  if (saved && saved.gameDataVersion !== currentData) {
    notes.push(
      `Saved with data release ${saved.gameDataVersion}; it's shown with the current release ${currentData}. Saving updates it.`,
    );
  }
  if (saved && saved.calculationVersion !== CALCULATION_VERSION) {
    notes.push(
      `Saved with calculation rules ${saved.calculationVersion}; recalculated here with ${CALCULATION_VERSION}.`,
    );
  }
  if (notes.length === 0) return null;
  return (
    <div className={`${box} border-sky-400/40 text-sky-100`} role="note">
      {notes.map((n) => (
        <p key={n}>{n}</p>
      ))}
    </div>
  );
}
