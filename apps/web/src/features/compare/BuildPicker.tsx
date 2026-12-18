"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import {
  buildItemId,
  buildKind,
  publishedItemId,
  publishedKind,
  type BuildKind,
  type PublishedBuild,
  type SavedBuild,
} from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { fieldClass, plainButton } from "@/features/community/styles";
import { ErrorText } from "@/features/community/ui";
import { KIND_LABEL } from "@/features/community/items";
import { buildErrorMessage, listAllMyBuilds } from "@/services/builds";
import { listSharedFor } from "@/services/community";
import { myBuildRef, refFromLink } from "./compareLink";

interface Option {
  ref: string;
  name: string;
  kind: BuildKind;
  itemId: string;
}

const mineOption = (b: SavedBuild): Option => ({
  ref: myBuildRef(b.id),
  name: b.name,
  kind: buildKind(b),
  itemId: buildItemId(b),
});

const sharedOption = (b: PublishedBuild): Option => ({
  ref: b.id,
  name: b.name,
  kind: publishedKind(b),
  itemId: publishedItemId(b),
});

/** Chooses a build for an empty side: one of yours, a shared one, or a pasted link. */
export function BuildPicker(props: {
  /** The build on the other side. Only builds of its kind are offered; its item's come first. */
  other: { ref: string; kind: BuildKind; itemId: string } | null;
  /** Warframe and weapon names by id. */
  itemNames: Record<string, string>;
  hrefFor: (ref: string) => string;
}) {
  const { other, itemNames, hrefFor } = props;
  const { user, ready } = useAuth();
  const router = useRouter();
  const linkId = useId();
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const uid = user?.uid;
  const itemId = other?.itemId;
  const kind = other?.kind;

  const mine = useOptions(uid ? `mine ${uid}` : null, () =>
    listAllMyBuilds(uid!).then((builds) => builds.map(mineOption)),
  );
  const shared = useOptions(kind && itemId ? `shared ${kind} ${itemId}` : null, () =>
    listSharedFor(kind!, itemId!).then((builds) => builds.map(sharedOption)),
  );

  const usable = (options: Option[]) =>
    options.filter((o) => o.ref !== other?.ref && (!kind || o.kind === kind));
  const sameFirst = (options: Option[]) => [
    ...options.filter((o) => o.itemId === itemId),
    ...options.filter((o) => o.itemId !== itemId),
  ];

  function openLink(e: FormEvent) {
    e.preventDefault();
    const ref = refFromLink(link);
    if (ref) router.push(hrefFor(ref), { scroll: false });
    else setLinkError("Paste the link of a shared build.");
  }

  const list = (title: string, { options, error }: Options, none: string) => (
    <div>
      <h3 className="text-sm font-medium text-slate-300">{title}</h3>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : !options ? (
        <p className="mt-1 text-sm text-slate-400">Loading…</p>
      ) : usable(options).length === 0 ? (
        <p className="mt-1 text-sm text-slate-400">{none}</p>
      ) : (
        <ul className="mt-1 max-h-56 divide-y divide-slate-800 overflow-y-auto rounded border border-slate-800">
          {sameFirst(usable(options)).map((o) => (
            <li key={o.ref}>
              <Link
                href={hrefFor(o.ref)}
                prefetch={false}
                scroll={false}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-sm text-slate-100 hover:bg-slate-800/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-300"
              >
                <span className="min-w-0 break-words">{o.name}</span>
                <span className="text-xs text-slate-400">
                  {itemNames[o.itemId] ?? o.itemId}
                  {!kind && o.kind !== "warframe" && ` · ${KIND_LABEL[o.kind]}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {!ready ? null : user ? (
        list(
          kind && kind !== "warframe"
            ? `Your saved ${KIND_LABEL[kind].toLowerCase()} weapon builds`
            : kind
              ? "Your saved Warframe builds"
              : "Your saved builds",
          mine,
          "No other saved builds.",
        )
      ) : (
        <p className="text-sm text-slate-300">
          <Link
            href={`/sign-in?next=${encodeURIComponent(hrefFor(""))}`}
            className="text-cyan-300 hover:underline"
          >
            Sign in
          </Link>{" "}
          to pick one of your own builds.
        </p>
      )}
      {itemId &&
        list(
          `Shared ${itemNames[itemId] ?? itemId} builds`,
          shared,
          "Nobody has shared another one yet.",
        )}
      <form onSubmit={openLink} className="text-sm">
        <label htmlFor={linkId} className="font-medium text-slate-300">
          Link to a shared build
        </label>
        <div className="flex items-start gap-2">
          <input
            id={linkId}
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setLinkError(null);
            }}
            autoComplete="off"
            className={fieldClass}
          />
          <button type="submit" className={`${plainButton} mt-1 shrink-0`}>
            Open
          </button>
        </div>
        <ErrorText>{linkError}</ErrorText>
      </form>
    </div>
  );
}

interface Options {
  options: Option[] | null;
  error: string | null;
}

/** Loads a list when `key` changes. Null loads nothing. */
function useOptions(key: string | null, load: () => Promise<Option[]>): Options {
  const [state, setState] = useState<(Options & { key: string }) | null>(null);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    load()
      .then((options) => !cancelled && setState({ key, options, error: null }))
      .catch(
        (err) => !cancelled && setState({ key, options: null, error: buildErrorMessage(err) }),
      );
    return () => {
      cancelled = true;
    };
    // `load` only depends on what's in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state : { options: null, error: null };
}
