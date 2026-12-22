"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { VEHICLES } from "@cephalon-forge/build-engine";
import { useAuth } from "@/features/authentication/AuthProvider";
import { BackToLoadout } from "@/components/builder/BackToLoadout";
import { keepLoadoutReturn } from "@/features/loadouts/returnTo";
import { builderHref } from "@/features/saved-builds/builderHref";
import {
  buildErrorMessage,
  createArchwingBuild,
  deleteBuild,
  getMySavedBuild,
  updateArchwingBuild,
} from "@/services/builds";
import {
  useArchwingCalculation,
  useArchwingCatalog,
  useArchwingEditor,
  useArchwingEditorStore,
  useVehicle,
} from "./ArchwingEditorContext";

type Status =
  | { kind: "idle" }
  | { kind: "busy"; label: string }
  | { kind: "done"; text: string }
  | { kind: "error"; text: string };

const button =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60";

/**
 * Build name, save / save as copy / delete. Writes only on an explicit click. Archwing and
 * Necramech builds are shared as part of a loadout.
 */
export function ArchwingSaveControls() {
  const vehicle = useVehicle();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { user, ready } = useAuth();
  const store = useArchwingEditorStore();
  const { gameDataVersion } = useArchwingCatalog();
  const name = useArchwingEditor((s) => s.name);
  const rename = useArchwingEditor((s) => s.rename);
  const saved = useArchwingEditor((s) => s.saved);
  const dirty = useArchwingEditor((s) => s.dirty);
  const archwing = useArchwingEditor((s) => s.archwing);
  const result = useArchwingCalculation();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "busy";

  async function save(asCopy = false) {
    const { configuration, name: current } = store.getState();
    const trimmed = current.trim();
    if (!trimmed) {
      setStatus({ kind: "error", text: "Give the build a name first." });
      return;
    }
    if (!user) return;
    const request = {
      name: asCopy ? `${trimmed} (copy)`.slice(0, 80) : trimmed,
      kind: vehicle.kind,
      itemId: archwing.id,
      gameDataVersion,
      configuration,
    };
    setStatus({ kind: "busy", label: "Saving…" });
    try {
      let buildId: string;
      if (saved && !asCopy) {
        await updateArchwingBuild(saved.buildId, request, result);
        buildId = saved.buildId;
      } else {
        buildId = await createArchwingBuild(user.uid, request, result);
      }
      if (asCopy) store.getState().rename(request.name);
      store.getState().markSaved({
        buildId,
        ownerId: user.uid,
        gameDataVersion,
        calculationVersion: VEHICLES[vehicle.kind].calculationVersion,
      });
      setStatus({
        kind: "done",
        text: result.valid ? "Saved." : "Saved as a draft. It still has problems to fix.",
      });
      if (!saved || asCopy)
        router.replace(
          keepLoadoutReturn(`${vehicle.builderPath}/${archwing.id}?build=${buildId}`, search),
          {
            scroll: false,
          },
        );
    } catch (err) {
      setStatus({ kind: "error", text: buildErrorMessage(err) });
    }
  }

  async function remove() {
    if (!saved || !window.confirm(`Delete "${name}"? This can't be undone.`)) return;
    setStatus({ kind: "busy", label: "Deleting…" });
    try {
      await deleteBuild(saved.buildId);
      store.getState().startNew();
      setStatus({ kind: "idle" });
      router.push("/builds");
    } catch (err) {
      setStatus({ kind: "error", text: buildErrorMessage(err) });
    }
  }

  const statusText =
    status.kind === "busy"
      ? status.label
      : status.kind === "done" && saved && !dirty
        ? status.text
        : status.kind === "error"
          ? status.text
          : dirty
            ? "Unsaved changes"
            : saved
              ? "All changes saved"
              : "Not saved yet";

  return (
    <div className="w-full space-y-2 sm:w-auto">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
          <label htmlFor="build-name" className="block text-xs font-medium text-slate-400">
            Build name
          </label>
          <input
            id="build-name"
            value={name}
            maxLength={80}
            onChange={(e) => rename(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        {!ready ? null : user ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => save(false)}
              className={`${button} border-cyan-400 bg-cyan-400 font-medium text-slate-950 hover:bg-cyan-300`}
            >
              {saved ? "Save changes" : "Save build"}
            </button>
            {saved && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => save(true)}
                  className={`${button} border-slate-700 text-slate-200 hover:border-slate-500`}
                >
                  Save as copy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={remove}
                  className={`${button} border-slate-700 text-slate-300 hover:border-rose-400 hover:text-rose-200`}
                >
                  Delete
                </button>
              </>
            )}
          </>
        ) : (
          <Link
            href={`/sign-in?next=${encodeURIComponent(search ? `${pathname}?${search}` : pathname)}`}
            className={`${button} inline-flex items-center border-cyan-400 text-cyan-200 hover:bg-cyan-400/10`}
          >
            Sign in to save
          </Link>
        )}
      </div>
      <p
        role="status"
        className={`text-xs ${status.kind === "error" ? "text-rose-300" : "text-slate-500"}`}
      >
        {statusText}
      </p>
      <BackToLoadout buildId={saved?.buildId ?? null} dirty={dirty} />
    </div>
  );
}

interface Failure {
  buildId: string;
  outcome: "not-found" | "error";
}

/** Opens the saved build named in `?build=`, like the weapon loader. */
export function ArchwingBuildLoader() {
  const vehicle = useVehicle();
  const version = VEHICLES[vehicle.kind].calculationVersion;
  const buildId = useSearchParams().get("build");
  const router = useRouter();
  const { user, ready } = useAuth();
  const store = useArchwingEditorStore();
  const archwingId = useArchwingEditor((s) => s.archwing.id);
  const saved = useArchwingEditor((s) => s.saved);
  const { gameDataVersion: currentData } = useArchwingCatalog();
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
        // Another kind of build, or one for another Archwing: open it where it belongs.
        if (!("kind" in build) || build.kind !== vehicle.kind || build.itemId !== archwingId) {
          router.replace(builderHref(build));
          return;
        }
        store.getState().load(build as Parameters<ReturnType<typeof store.getState>["load"]>[0]);
      })
      .catch(() => !cancelled && setFailure({ buildId, outcome: "error" }));
    return () => {
      cancelled = true;
    };
  }, [buildId, showing, ready, user, archwingId, store, router, vehicle.kind]);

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
          href={`/sign-in?next=${encodeURIComponent(`${vehicle.builderPath}/${archwingId}?build=${buildId}`)}`}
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
  if (saved && saved.calculationVersion !== version) {
    notes.push(
      `Saved with ${vehicle.label} rules ${saved.calculationVersion}; recalculated here with ${version}.`,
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
