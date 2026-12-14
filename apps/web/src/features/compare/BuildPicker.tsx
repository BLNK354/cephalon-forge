"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import type { PublishedBuild, SavedWarframeBuild } from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { fieldClass, plainButton } from "@/features/community/styles";
import { ErrorText } from "@/features/community/ui";
import { buildErrorMessage, listMyBuilds } from "@/services/builds";
import { listSharedFor } from "@/services/community";
import { myBuildRef, refFromLink } from "./compareLink";

interface Option {
  ref: string;
  name: string;
  warframeId: string;
}

const toOption =
  (mine: boolean) =>
  (b: SavedWarframeBuild | PublishedBuild): Option => ({
    ref: mine ? myBuildRef(b.id) : b.id,
    name: b.name,
    warframeId: b.warframeId,
  });

/** Chooses a build for an empty side: one of yours, a shared one, or a pasted link. */
export function BuildPicker(props: {
  /** The build on the other side. Its Warframe's builds come first. */
  other: { ref: string; warframeId: string } | null;
  warframeNames: Record<string, string>;
  hrefFor: (ref: string) => string;
}) {
  const { other, warframeNames, hrefFor } = props;
  const { user, ready } = useAuth();
  const router = useRouter();
  const linkId = useId();
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const uid = user?.uid;
  const warframeId = other?.warframeId;

  const mine = useOptions(uid ? `mine ${uid}` : null, () =>
    listMyBuilds(uid!).then((builds) => builds.map(toOption(true))),
  );
  const shared = useOptions(warframeId ? `shared ${warframeId}` : null, () =>
    listSharedFor(warframeId!).then((builds) => builds.map(toOption(false))),
  );

  const usable = (options: Option[]) => options.filter((o) => o.ref !== other?.ref);
  const sameFirst = (options: Option[]) => [
    ...options.filter((o) => o.warframeId === warframeId),
    ...options.filter((o) => o.warframeId !== warframeId),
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
                  {warframeNames[o.warframeId] ?? o.warframeId}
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
        list("Your saved builds", mine, "No other saved builds.")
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
      {warframeId &&
        list(
          `Shared ${warframeNames[warframeId] ?? "Warframe"} builds`,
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
