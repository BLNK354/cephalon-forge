"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { WEAPON_CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { useAuth } from "@/features/authentication/AuthProvider";
import { BackToLoadout } from "@/components/builder/BackToLoadout";
import { keepLoadoutReturn } from "@/features/loadouts/returnTo";
import { PublishDialog } from "@/features/community/PublishDialog";
import {
  buildErrorMessage,
  createWeaponBuild,
  deleteBuild,
  updateWeaponBuild,
} from "@/services/builds";
import {
  useWeaponCalculation,
  useWeaponCatalog,
  useWeaponEditor,
  useWeaponEditorStore,
} from "./WeaponEditorContext";

type Status =
  | { kind: "idle" }
  | { kind: "busy"; label: string }
  | { kind: "done"; text: string }
  | { kind: "error"; text: string };

const button =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60";

/** Build name, save / share / save as copy / delete. Writes only on an explicit click. */
export function WeaponSaveControls() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { user, ready } = useAuth();
  const store = useWeaponEditorStore();
  const { gameDataVersion } = useWeaponCatalog();
  const name = useWeaponEditor((s) => s.name);
  const rename = useWeaponEditor((s) => s.rename);
  const saved = useWeaponEditor((s) => s.saved);
  // A remix credits the shared build it came from; so do its copies once saved.
  const basedOn = useWeaponEditor((s) => s.saved?.basedOn ?? s.remix?.basedOn);
  const isRemix = useWeaponEditor((s) =>
    s.saved ? Boolean(s.saved.remix) : Boolean(s.remix?.basedOn),
  );
  const dirty = useWeaponEditor((s) => s.dirty);
  const weapon = useWeaponEditor((s) => s.weapon);
  const result = useWeaponCalculation();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [sharing, setSharing] = useState(false);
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
      kind: weapon.slot,
      itemId: weapon.id,
      gameDataVersion,
      configuration,
    };
    setStatus({ kind: "busy", label: "Saving…" });
    try {
      let buildId: string;
      if (saved && !asCopy) {
        await updateWeaponBuild(saved.buildId, request, result);
        buildId = saved.buildId;
      } else {
        buildId = await createWeaponBuild(user.uid, request, result, basedOn, isRemix);
      }
      if (asCopy) store.getState().rename(request.name);
      store.getState().markSaved({
        buildId,
        ownerId: user.uid,
        gameDataVersion,
        calculationVersion: WEAPON_CALCULATION_VERSION,
        basedOn,
        remix: Boolean(basedOn) && isRemix,
      });
      setStatus({
        kind: "done",
        text: result.valid ? "Saved." : "Saved as a draft. It still has problems to fix.",
      });
      if (!saved || asCopy)
        router.replace(keepLoadoutReturn(`/builder/weapon/${weapon.id}?build=${buildId}`, search), {
          scroll: false,
        });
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
                  onClick={() => setSharing(true)}
                  className={`${button} border-amber-200/60 text-amber-100 hover:border-amber-200`}
                >
                  Share
                </button>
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
      {sharing && user && saved && (
        <PublishDialog
          key={saved.buildId}
          user={user}
          buildId={saved.buildId}
          buildName={name}
          formaCount={result.forma.total}
          kind={weapon.slot}
          itemName={weapon.name}
          problem={
            dirty
              ? "Save your changes first, then share the build."
              : result.valid
                ? null
                : "Fix this build's problems and save it before sharing."
          }
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
