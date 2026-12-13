"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "@/features/authentication/AuthProvider";
import { communityErrorMessage, hasLiked, setLiked } from "@/services/community";
import { likesText } from "./likes";
import { plainButton } from "./styles";
import { Dialog, ErrorText } from "./ui";
import { VerifyEmail } from "./VerifyEmail";

interface Props {
  buildId: string;
  authorId: string;
  likeCount: number;
}

/** The number of likes, as a button for players who can like the build. */
export function LikeButton(props: Props) {
  const { user, ready } = useAuth();
  if (!ready || user?.uid === props.authorId) {
    return <span className="px-1 text-sm text-slate-300">{likesText(props.likeCount)}</span>;
  }
  if (!user) {
    return (
      <Link
        href={`/sign-in?next=${encodeURIComponent(`/community/${props.buildId}`)}`}
        aria-label={`Sign in to like. ${likesText(props.likeCount)}`}
        className={plainButton}
      >
        <Heart filled={false} /> {props.likeCount}
      </Link>
    );
  }
  // Keyed, so a new account or a fresh count from the server starts clean.
  return <PlayerLike key={`${user.uid}-${props.likeCount}`} user={user} {...props} />;
}

function PlayerLike({ user, buildId, likeCount }: Props & { user: User }) {
  const [liked, setLikedState] = useState<boolean | null>(null);
  const [count, setCount] = useState(likeCount);
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    hasLiked(user.uid, buildId)
      .then((v) => !cancelled && setLikedState(v))
      .catch((err) => !cancelled && setError(communityErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [user, buildId]);

  async function toggle() {
    const next = !liked;
    setBusy(true);
    setError(null);
    try {
      await setLiked(user.uid, buildId, next);
      setLikedState(next);
      setCount((n) => n + (next ? 1 : -1));
    } catch (err) {
      setError(communityErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={liked ?? false}
        aria-label={`Like. ${likesText(count)}`}
        disabled={busy || liked === null}
        onClick={() => (user.emailVerified ? toggle() : setVerifying(true))}
        className={`${plainButton} aria-pressed:border-rose-400/60 aria-pressed:text-rose-200`}
      >
        <Heart filled={liked ?? false} /> {count}
      </button>
      <ErrorText>{error}</ErrorText>
      {verifying && (
        <Dialog title="Like this build" onClose={() => setVerifying(false)}>
          <VerifyEmail
            user={user}
            purpose="to like builds"
            onVerified={() => {
              setVerifying(false);
              toggle();
            }}
          />
        </Dialog>
      )}
    </>
  );
}

function Heart({ filled }: { filled: boolean }) {
  return (
    <span aria-hidden className="mr-1.5 text-base leading-none">
      {filled ? "♥" : "♡"}
    </span>
  );
}
