"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { isPublishedWeapon } from "@cephalon-forge/shared";
import { builderPath } from "@/features/community/items";
import { compareHref, myBuildRef } from "@/features/compare/compareLink";
import { getDisplayName, getPublishedBuild } from "@/services/community";
import { useEditor, useEditorStore } from "./EditorContext";

interface Failure {
  buildId: string;
  outcome: "not-found" | "error";
}

const box = "rounded-lg border px-4 py-3 text-sm";

/**
 * Opens the shared build named in `?remix=` as a new, unsaved build, and says whose
 * build it came from. Anyone can remix; saving needs signing in, as for any build.
 */
export function RemixLoader() {
  const remixId = useSearchParams().get("remix");
  const router = useRouter();
  const store = useEditorStore();
  const warframeId = useEditor((s) => s.warframe.id);
  const remix = useEditor((s) => s.remix);
  const saved = useEditor((s) => s.saved);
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
      if (isPublishedWeapon(build)) {
        router.replace(`${builderPath(build.kind, build.itemId)}?remix=${build.id}`);
        return;
      }
      if (build.warframeId !== warframeId) {
        router.replace(`/builder/${build.warframeId}?remix=${build.id}`);
        return;
      }
      const authorName = await getDisplayName(build.authorId).catch(() => null);
      if (cancelled) return;
      store.getState().startRemix({
        buildId: build.id,
        name: build.name,
        authorName,
        goal: build.goal,
        ...(build.visibility === "public" && { basedOn: build.id }),
        configuration: build.configuration,
      });
    })().catch(() => !cancelled && setFailure({ buildId: remixId, outcome: "error" }));
    return () => {
      cancelled = true;
    };
  }, [remixId, showing, warframeId, store, router]);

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
          : "Nothing is saved until you save it, and the original stays as it is."}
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
