"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { WEAPON_CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { isWeaponBuildKind, type SavedWeaponBuild } from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { builderHref } from "@/features/saved-builds/builderHref";
import { getMySavedBuild } from "@/services/builds";
import { useWeaponCatalog, useWeaponEditor, useWeaponEditorStore } from "./WeaponEditorContext";

interface Failure {
  buildId: string;
  outcome: "not-found" | "error";
}

/**
 * Opens the saved build named in `?build=` and shows notices about it: loading, not found or
 * not yours, and when it was saved with older data or rules. Works like the Warframe loader.
 */
export function WeaponBuildLoader() {
  const buildId = useSearchParams().get("build");
  const router = useRouter();
  const { user, ready } = useAuth();
  const store = useWeaponEditorStore();
  const weaponId = useWeaponEditor((s) => s.weapon.id);
  const saved = useWeaponEditor((s) => s.saved);
  const { gameDataVersion: currentData } = useWeaponCatalog();
  const [failure, setFailure] = useState<Failure | null>(null);

  // Opened again without `?build=`, it must be a new build, or saving would overwrite the old one.
  useLayoutEffect(() => {
    const named = new URLSearchParams(window.location.search).has("build");
    if (!named && store.getState().saved) store.getState().startNew();
  }, [store]);

  // Never leave someone's saved build on screen after they sign out.
  useLayoutEffect(() => {
    if (ready && saved && saved.ownerId !== user?.uid) store.getState().startNew();
  }, [ready, saved, user, store]);

  const showing = Boolean(buildId) && saved?.buildId === buildId;
  let state: "none" | "loading" | "loaded" | "signed-out" | "not-found" | "error";
  if (!buildId) state = "none";
  else if (showing) state = "loaded";
  else if (!ready) state = "loading";
  else if (!user) state = "signed-out";
  else if (failure?.buildId === buildId) state = failure.outcome;
  else state = "loading";

  useEffect(() => {
    if (!buildId || showing || !ready || !user) return;
    let cancelled = false;
    getMySavedBuild(buildId)
      .then((build) => {
        if (cancelled) return;
        if (!build) return setFailure({ buildId, outcome: "not-found" });
        // A Warframe, companion or Archwing build, or one for another weapon: open it where it belongs.
        if (!("kind" in build) || !isWeaponBuildKind(build.kind) || build.itemId !== weaponId) {
          router.replace(builderHref(build));
          return;
        }
        store.getState().load(build as SavedWeaponBuild);
      })
      .catch(() => !cancelled && setFailure({ buildId, outcome: "error" }));
    return () => {
      cancelled = true;
    };
  }, [buildId, showing, ready, user, weaponId, store, router]);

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
          href={`/sign-in?next=${encodeURIComponent(`/builder/weapon/${weaponId}?build=${buildId}`)}`}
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
  if (saved && saved.calculationVersion !== WEAPON_CALCULATION_VERSION) {
    notes.push(
      `Saved with weapon rules ${saved.calculationVersion}; recalculated here with ${WEAPON_CALCULATION_VERSION}.`,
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
