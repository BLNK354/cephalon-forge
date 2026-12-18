"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { publishedItemId, publishedKind } from "@cephalon-forge/shared";
import { compareHref, myBuildRef } from "@/features/compare/compareLink";
import { builderPath } from "@/features/community/items";
import { getDisplayName, getPublishedBuild } from "@/services/community";
import { useWeaponEditor, useWeaponEditorStore } from "./WeaponEditorContext";

interface Failure {
  buildId: string;
  outcome: "not-found" | "error";
}

const box = "rounded-lg border px-4 py-3 text-sm";

/**
 * Opens the shared build named in `?remix=` as a new, unsaved weapon build, and says whose
 * build it came from. Works like the Warframe one; the build maker then helps change it.
 */
export function WeaponRemixLoader() {
  const remixId = useSearchParams().get("remix");
  const router = useRouter();
  const store = useWeaponEditorStore();
  const weaponId = useWeaponEditor((s) => s.weapon.id);
  const remix = useWeaponEditor((s) => s.remix);
  const saved = useWeaponEditor((s) => s.saved);
  const [failure, setFailure] = useState<Failure | null>(null);

  // Already showing it (just opened, or the player came back to it): keep their edits.
  const showing = Boolean(remixId) && remix?.buildId === remixId;

  useEffect(() => {
    if (!remixId || showing) return;
    let cancelled = false;
    (async () => {
      const build = await getPublishedBuild(remixId);
      if (cancelled) return;
      if (!build) return setFailure({ buildId: remixId, outcome: "not-found" });
      const kind = publishedKind(build);
      const itemId = publishedItemId(build);
      if (kind === "warframe" || itemId !== weaponId) {
        router.replace(`${builderPath(kind, itemId)}?remix=${build.id}`);
        return;
      }
      const authorName = await getDisplayName(build.authorId).catch(() => null);
      if (cancelled) return;
      store.getState().startRemix(
        {
          buildId: build.id,
          name: build.name,
          authorName,
          ...(build.visibility === "public" && { basedOn: build.id }),
        },
        build.configuration,
      );
    })().catch(() => !cancelled && setFailure({ buildId: remixId, outcome: "error" }));
    return () => {
      cancelled = true;
    };
  }, [remixId, showing, weaponId, store, router]);

  if (remixId && !showing) {
    if (failure?.buildId === remixId) {
      return (
        <p className={`${box} border-rose-500/40 text-rose-200`} role="alert">
          {failure.outcome === "not-found"
            ? "This build isn't shared any more, so it can't be remixed."
            : "The shared build couldn't be loaded. Check your connection and reload."}{" "}
          <Link href="/community" className="underline">
            Community builds
          </Link>
        </p>
      );
    }
    return (
      <p className={`${box} border-slate-800 text-slate-400`} role="status">
        Loading the build to remix…
      </p>
    );
  }
  if (!remix) return null;

  return (
    <div className={`${box} border-violet-400/40 text-violet-100`} role="note">
      <p>
        {saved ? "Remix of " : "Remixing "}
        <Link href={`/community/${remix.buildId}`} className="font-medium underline">
          {remix.name}
        </Link>
        {remix.authorName && ` by ${remix.authorName}`}.{" "}
        {saved
          ? "Saved as your own build."
          : "Nothing is saved until you save it, and the original stays as it is. The build maker can change it towards a goal."}
      </p>
      {saved && (
        <p className="mt-1">
          <Link
            href={compareHref(remix.buildId, myBuildRef(saved.buildId))}
            prefetch={false}
            className="underline"
          >
            Compare with the original
          </Link>{" "}
          <span className="text-violet-200/80">(shows your saved version)</span>
        </p>
      )}
      {!remix.basedOn && (
        <p className="mt-1 text-violet-200/80">
          The original is unlisted, so your build won&apos;t link to it.
        </p>
      )}
    </div>
  );
}
