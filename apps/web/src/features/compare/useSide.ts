import { useEffect, useState } from "react";
import {
  buildItemId,
  buildKind,
  publishedItemId,
  publishedKind,
  type BuildConfiguration,
  type BuildKind,
} from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { builderPath } from "@/features/community/items";
import { buildErrorMessage, getMySavedBuild } from "@/services/builds";
import { getDisplayName, getPublishedBuild } from "@/services/community";
import { parseRef } from "./compareLink";

export interface SideBuild {
  ref: string;
  name: string;
  kind: BuildKind;
  /** The Warframe or weapon. */
  itemId: string;
  configuration: BuildConfiguration;
  href: string;
  mine: boolean;
  /** Null for your own saved build, and for authors without a name. */
  authorName: string | null;
}

export type Side =
  | { kind: "empty" }
  | { kind: "loading" }
  | { kind: "sign-in" }
  | { kind: "missing"; mine: boolean }
  | { kind: "error"; message: string }
  | { kind: "ready"; build: SideBuild };

async function loadSide(ref: string, id: string, mine: boolean): Promise<Side> {
  const build = mine ? await getMySavedBuild(id) : await getPublishedBuild(id);
  if (!build) return { kind: "missing", mine };
  const [kind, itemId] =
    "authorId" in build
      ? [publishedKind(build), publishedItemId(build)]
      : [buildKind(build), buildItemId(build)];
  return {
    kind: "ready",
    build: {
      ref,
      name: build.name,
      kind,
      itemId,
      configuration: build.configuration,
      mine,
      href: mine ? `${builderPath(kind, itemId)}?build=${id}` : `/community/${id}`,
      // A missing name shouldn't hide the build.
      authorName:
        "authorId" in build ? await getDisplayName(build.authorId).catch(() => null) : null,
    },
  };
}

/** Loads the build behind `?a=` or `?b=`. */
export function useSide(ref: string | null): Side {
  const { user, ready } = useAuth();
  const parsed = parseRef(ref);
  const uid = user?.uid ?? null;
  // Shared builds load the same for everyone, so signing in doesn't matter to them.
  const key = parsed && ref + (parsed.mine ? `@${uid}` : "");
  const waiting = parsed?.mine === true && !ready;
  const signIn = parsed?.mine === true && ready && !uid;
  const [loaded, setLoaded] = useState<{ key: string; side: Side } | null>(null);

  const { id, mine } = parsed ?? { id: null, mine: false };
  useEffect(() => {
    if (!ref || !id || !key || waiting || signIn) return;
    let cancelled = false;
    loadSide(ref, id, mine)
      .catch((err): Side => ({ kind: "error", message: buildErrorMessage(err) }))
      .then((side) => !cancelled && setLoaded({ key, side }));
    return () => {
      cancelled = true;
    };
  }, [ref, id, mine, key, waiting, signIn]);

  if (!ref) return { kind: "empty" };
  if (!parsed) return { kind: "missing", mine: false };
  if (signIn) return { kind: "sign-in" };
  return loaded?.key === key ? loaded.side : { kind: "loading" };
}
