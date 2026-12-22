"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildItemId, buildKind, type BuildKind, type SavedBuild } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { useAuth } from "@/features/authentication/AuthProvider";
import { PublicName } from "@/features/community/PublicName";
import { compareHref, myBuildRef } from "@/features/compare/compareLink";
import { listMyPublished } from "@/services/community";
import { buildErrorMessage, deleteBuild, listAllMyBuilds } from "@/services/builds";
import { artFolderFor } from "@/features/community/items";
import { builderHref } from "./builderHref";

type State =
  | { kind: "loading" }
  | {
      kind: "ready";
      builds: SavedBuild[];
      shared: Awaited<ReturnType<typeof listMyPublished>>;
    }
  | { kind: "error"; message: string };

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

interface Props {
  /** Display names by Warframe, weapon and companion id. */
  warframeNames: Record<string, string>;
  weaponNames: Record<string, string>;
  companionNames: Record<string, string>;
  archwingNames: Record<string, string>;
  necramechNames: Record<string, string>;
  kdriveNames: Record<string, string>;
  ampNames: Record<string, string>;
  currentDataVersion: string;
}

const KIND_LABELS: Record<BuildKind, string> = {
  warframe: "Warframes",
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  "arch-gun": "Arch-guns",
  "arch-melee": "Arch-melee",
  companion: "Companions",
  archwing: "Archwings",
  necramech: "Necramechs",
  "k-drive": "K-Drives",
  amp: "Amps",
  railjack: "Railjack",
};

/** There's one Railjack. */
const RAILJACK_NAMES: Record<string, string> = { railjack: "Railjack" };

/** Keyed by account, so one account's list is never shown to the next. */
export function MyBuildsList(props: Props) {
  const { user } = useAuth();
  return <AccountBuilds key={user?.uid ?? "signed-out"} {...props} />;
}

function AccountBuilds(props: Props) {
  const { user, ready } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [deleting, setDeleting] = useState<string | null>(null);
  const [filter, setFilter] = useState<BuildKind | "all">("all");

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    // Sharing labels are extra: the list still works without them.
    Promise.all([listAllMyBuilds(user.uid), listMyPublished(user.uid).catch(() => ({}))])
      .then(([builds, shared]) => !cancelled && setState({ kind: "ready", builds, shared }))
      .catch(
        () => !cancelled && setState({ kind: "error", message: "Your builds couldn't be loaded." }),
      );
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  async function remove(build: SavedBuild) {
    if (
      !window.confirm(
        `Delete "${build.name}"?${state.kind === "ready" && state.shared[build.id] ? " Its shared page goes too." : ""} This can't be undone.`,
      )
    )
      return;
    setDeleting(build.id);
    try {
      await deleteBuild(build.id);
      setState((s) =>
        s.kind === "ready" ? { ...s, builds: s.builds.filter((b) => b.id !== build.id) } : s,
      );
    } catch (err) {
      window.alert(buildErrorMessage(err));
    } finally {
      setDeleting(null);
    }
  }

  if (!ready) return <p className="text-slate-400">Loading…</p>;
  if (!user) {
    return (
      <p className="text-slate-300">
        <Link href="/sign-in?next=/builds" className="text-cyan-300 hover:underline">
          Sign in
        </Link>{" "}
        to see your saved builds.
      </p>
    );
  }
  if (state.kind === "loading")
    return (
      <p className="text-slate-400" role="status">
        Loading your builds…
      </p>
    );
  if (state.kind === "error")
    return (
      <p className="text-rose-300" role="alert">
        {state.message}
      </p>
    );
  if (state.builds.length === 0) {
    return (
      <p className="text-slate-300">
        No saved builds yet.{" "}
        <Link href="/builder" className="text-cyan-300 hover:underline">
          Start one
        </Link>
        .
      </p>
    );
  }

  const { shared } = state;
  const kinds = (Object.keys(KIND_LABELS) as BuildKind[]).filter((k) =>
    state.builds.some((b) => buildKind(b) === k),
  );
  const shown = state.builds.filter((b) => filter === "all" || buildKind(b) === filter);
  const filterButton = (value: BuildKind | "all", label: string) => (
    <button
      key={value}
      type="button"
      aria-pressed={filter === value}
      onClick={() => setFilter(value)}
      className={`min-h-9 rounded-full border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300 ${filter === value ? "border-cyan-300 bg-cyan-300/10 text-cyan-100" : "border-slate-700 text-slate-300 hover:border-slate-500"}`}
    >
      {label}
    </button>
  );
  return (
    <>
      <PublicName user={user} />
      {kinds.length > 1 && (
        <div role="group" aria-label="Show builds for" className="mt-6 flex flex-wrap gap-2">
          {filterButton("all", "All")}
          {kinds.map((k) => filterButton(k, KIND_LABELS[k]))}
        </div>
      )}
      <ul className="mt-6 space-y-3">
        {shown.map((b) => {
          const kind = buildKind(b);
          const itemId = buildItemId(b);
          const names =
            kind === "warframe"
              ? props.warframeNames
              : kind === "companion"
                ? props.companionNames
                : kind === "archwing"
                  ? props.archwingNames
                  : kind === "necramech"
                    ? props.necramechNames
                    : kind === "k-drive"
                      ? props.kdriveNames
                      : kind === "amp"
                        ? props.ampNames
                        : kind === "railjack"
                          ? RAILJACK_NAMES
                          : props.weaponNames;
          const itemName = names[itemId] ?? itemId;
          return (
            <li key={b.id} className="hud flex flex-wrap items-center justify-between gap-3 p-3">
              <GameArt
                folder={artFolderFor(kind)}
                id={itemId}
                className="h-16 w-16 object-contain object-bottom"
              />
              <Link
                href={builderHref(b)}
                className="min-w-0 flex-1 basis-44 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
              >
                <span className="block truncate font-medium text-slate-100 hover:text-cyan-200">
                  {b.name}
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  {itemName}
                  {kind === "companion" || kind === "archwing" || kind === "necramech"
                    ? ` (${kind})`
                    : kind === "k-drive"
                      ? " (K-Drive)"
                      : kind === "amp"
                        ? " (Operator and Amp)"
                        : kind !== "warframe" &&
                          kind !== "railjack" &&
                          ` (${KIND_LABELS[kind].toLowerCase()})`}{" "}
                  · updated {dateFormat.format(b.updatedAt)}
                </span>
                <span className="mt-1 flex flex-wrap gap-2 text-xs">
                  <span className={b.validation.valid ? "text-emerald-300" : "text-amber-300"}>
                    {b.validation.valid
                      ? "Valid"
                      : `Draft · ${b.validation.errorCount} problem${b.validation.errorCount === 1 ? "" : "s"}`}
                  </span>
                  {b.gameDataVersion !== props.currentDataVersion && (
                    <span className="text-sky-300">Older data ({b.gameDataVersion})</span>
                  )}
                </span>
              </Link>
              {shared[b.id] && (
                <Link
                  href={`/community/${b.id}`}
                  aria-label={`Shared page of ${b.name}`}
                  className="inline-flex min-h-10 items-center rounded-md border border-emerald-400/40 px-3 text-sm text-emerald-200 hover:border-emerald-300 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {shared[b.id] === "public" ? "Public" : "Unlisted"}
                </Link>
              )}
              {kind === "warframe" && (
                <Link
                  href={compareHref(myBuildRef(b.id), null)}
                  prefetch={false}
                  aria-label={`Compare ${b.name}`}
                  className="inline-flex min-h-10 items-center rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-cyan-300 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  Compare
                </Link>
              )}
              <button
                type="button"
                disabled={deleting === b.id}
                onClick={() => remove(b)}
                aria-label={`Delete ${b.name}`}
                className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-rose-400 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-60"
              >
                {deleting === b.id ? "Deleting…" : "Delete"}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
