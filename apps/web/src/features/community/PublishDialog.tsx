"use client";

import type { User } from "firebase/auth";
import { COMMUNITY_RULES } from "@cephalon-forge/build-engine";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  BUILD_CONTENT,
  DESCRIPTION_MAX,
  goalsFor,
  type BuildContent,
  type BuildKind,
  type PublishDetails,
  type PublishVisibility,
} from "@cephalon-forge/shared";
import {
  communityErrorMessage,
  getDisplayName,
  getPublishedBuild,
  publishBuild,
  unpublishBuild,
} from "@/services/community";
import { CopyLinkButton } from "./CopyLinkButton";
import { DisplayNameForm } from "./DisplayNameForm";
import { dangerButton, fieldClass, primaryButton } from "./styles";
import { Dialog, ErrorText } from "./ui";
import { VerifyEmail } from "./VerifyEmail";

const VISIBILITY: Record<PublishVisibility, { label: string; hint: string }> = {
  public: {
    label: "Public",
    hint: `Anyone can open it. It's listed on the Community page. Once it has ${COMMUNITY_RULES.minLikes} likes, it also helps the build maker learn what players use: what it equips is counted with other liked builds, as totals, without your name.`,
  },
  unlisted: {
    label: "Unlisted",
    hint: "Only people you give the link to can open it. It isn't counted for the build maker.",
  },
};

const newDetails = (kind: BuildKind): PublishDetails => ({
  description: "",
  goal: kind === "warframe" ? "general" : "sustained",
  content: "any",
  visibility: "public",
});

type Loaded = { name: string | null; details: PublishDetails | null; picked: boolean };

/** Everything between a saved build and its public page. */
export function PublishDialog(props: {
  user: User;
  buildId: string;
  buildName: string;
  formaCount: number;
  kind: BuildKind;
  /** The Warframe's or weapon's name, for search. */
  itemName: string;
  /** Why the saved build can't be published right now, if it can't. */
  problem: string | null;
  onClose: () => void;
}) {
  const { user, buildId } = props;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState(user.emailVerified);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDisplayName(user.uid), getPublishedBuild(buildId)])
      .then(([name, published]) => {
        if (cancelled) return;
        setLoaded({
          name,
          picked: published?.picked ?? false,
          details: published && {
            description: published.description,
            goal: published.goal,
            content: published.content,
            visibility: published.visibility,
          },
        });
      })
      .catch((err) => !cancelled && setError(communityErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [user, buildId]);

  let body;
  if (!loaded) {
    body = error ? <ErrorText>{error}</ErrorText> : <p role="status">Loading…</p>;
  } else if (!verified) {
    body = (
      <VerifyEmail
        user={user}
        purpose="to publish builds"
        onVerified={(name) => {
          setLoaded({ ...loaded, name });
          setVerified(true);
        }}
      />
    );
  } else if (!loaded.name) {
    body = (
      <DisplayNameForm
        uid={user.uid}
        current={null}
        onSaved={(name) => setLoaded({ ...loaded, name })}
      />
    );
  } else {
    body = (
      <PublishForm
        {...props}
        authorName={loaded.name}
        published={loaded.details}
        picked={loaded.picked}
      />
    );
  }
  return (
    <Dialog title="Share build" onClose={props.onClose}>
      {body}
    </Dialog>
  );
}

function PublishForm(props: {
  user: User;
  buildId: string;
  buildName: string;
  formaCount: number;
  kind: BuildKind;
  itemName: string;
  problem: string | null;
  authorName: string;
  published: PublishDetails | null;
  picked: boolean;
  onClose: () => void;
}) {
  const [live, setLive] = useState(props.published !== null);
  const [details, setDetails] = useState(props.published ?? newDetails(props.kind));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const change = (part: Partial<PublishDetails>) => {
    setDetails((d) => ({ ...d, ...part }));
    setDone(null);
  };

  async function run(action: () => Promise<void>, message: string, nowLive: boolean) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
      setLive(nowLive);
      setDone(message);
    } catch (err) {
      setError(communityErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    run(
      () => publishBuild(props.user.uid, props.buildId, details, props),
      live ? "The shared build is up to date." : "Your build is shared.",
      true,
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-sm">
      <p className="text-slate-300">
        Sharing <strong className="text-slate-50">{props.buildName}</strong> as{" "}
        <strong className="text-slate-50">{props.authorName}</strong>. Later changes stay private
        until you update the shared copy here.
      </p>

      {live && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-400/40 p-3">
          <span className="mr-auto text-emerald-200">This build is shared.</span>
          <Link
            href={`/community/${props.buildId}`}
            onClick={props.onClose}
            className="text-cyan-300 underline"
          >
            View page
          </Link>
          <CopyLinkButton path={`/community/${props.buildId}`} />
        </div>
      )}

      <div>
        <label htmlFor="publish-description" className="font-medium text-slate-300">
          Description <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <textarea
          id="publish-description"
          rows={4}
          maxLength={DESCRIPTION_MAX}
          value={details.description}
          onChange={(e) => change({ description: e.target.value })}
          placeholder="How to play it, and what to swap."
          className={fieldClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="publish-goal" className="font-medium text-slate-300">
            Goal
          </label>
          <select
            id="publish-goal"
            value={details.goal}
            onChange={(e) => change({ goal: e.target.value as PublishDetails["goal"] })}
            className={fieldClass}
          >
            {Object.entries(goalsFor(props.kind)).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="publish-content" className="font-medium text-slate-300">
            Made for
          </label>
          <select
            id="publish-content"
            value={details.content}
            onChange={(e) => change({ content: e.target.value as BuildContent })}
            className={fieldClass}
          >
            {Object.entries(BUILD_CONTENT).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="font-medium text-slate-300">Who can see it</legend>
        {Object.entries(VISIBILITY).map(([id, v]) => (
          <label key={id} className="flex gap-3 rounded-md border border-slate-800 p-3">
            <input
              type="radio"
              name="visibility"
              checked={details.visibility === id}
              onChange={() => change({ visibility: id as PublishVisibility })}
              className="mt-0.5 accent-cyan-400"
            />
            <span>
              <span className="font-medium text-slate-100">{v.label}</span>
              <span className="block text-xs text-slate-400">{v.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {props.picked && live && (
        <p className="text-amber-200">
          A moderator picked this build. Updating it removes the pick, because the pick is for the
          version they saw.
        </p>
      )}
      {props.problem && <p className="text-amber-200">{props.problem}</p>}
      <ErrorText>{error}</ErrorText>
      {done && (
        <p role="status" className="text-emerald-300">
          {done}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || props.problem !== null} className={primaryButton}>
          {busy ? "Working…" : live ? "Update shared build" : "Publish"}
        </button>
        {live && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(
                () => unpublishBuild(props.buildId),
                "No longer shared. Its page is gone; your saved build is still here.",
                false,
              )
            }
            className={dangerButton}
          >
            Stop sharing
          </button>
        )}
      </div>
    </form>
  );
}
