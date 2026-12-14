"use client";

import type { User } from "firebase/auth";
import type { DocumentSnapshot } from "firebase/firestore";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { deleteComment, listComments, type Comment } from "@/services/comments";
import { communityErrorMessage } from "@/services/community";
import { removeComment } from "@/services/moderation";
import { AuthorLink } from "./AuthorLink";
import { CommentForm } from "./CommentForm";
import { formatDate } from "./dates";
import { PlayerButtons } from "./ModeratorTools";
import { ReportDialog } from "./ReportDialog";
import { plainButton } from "./styles";
import { ErrorText } from "./ui";
import { useAction } from "./useAction";
import { useModerator } from "./useModerator";

interface Thread {
  id: string;
  /** Null when it was deleted but has answers. */
  first: Comment | null;
  replies: Comment[];
}

/** The list comes sorted by thread, so threads keep the order they first appear in. */
function toThreads(comments: Comment[]): Thread[] {
  const threads = new Map<string, Thread>();
  for (const c of comments) {
    const id = c.replyTo ?? c.id;
    const thread = threads.get(id) ?? { id, first: null, replies: [] };
    if (c.replyTo) thread.replies.push(c);
    else thread.first = c;
    threads.set(id, thread);
  }
  for (const t of threads.values()) t.replies.sort((a, b) => a.createdAt - b.createdAt);
  return [...threads.values()];
}

/** Adds comments that aren't there yet: one just posted can come again with a later page. */
const merge = (a: Comment[], b: Comment[]) => [
  ...a,
  ...b.filter((c) => !a.some((other) => other.id === c.id)),
];

export function Comments(props: { buildId: string; buildAuthorId: string }) {
  const { buildId } = props;
  const { user, ready } = useAuth();
  const moderator = useModerator() ?? null;
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [next, setNext] = useState<DocumentSnapshot | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const more = useAction();

  const load = useCallback(
    () =>
      listComments(buildId, null)
        .then((page) => {
          setComments(page.comments);
          setNext(page.next);
          setFailed(null);
        })
        .catch((err) => setFailed(communityErrorMessage(err))),
    [buildId],
  );
  useEffect(() => {
    load();
  }, [load]);

  const showMore = () =>
    more.run(async () => {
      const page = await listComments(buildId, next);
      setComments((old) => merge(old ?? [], page.comments));
      setNext(page.next);
    });

  function posted(comment: Comment) {
    setReplyingTo(null);
    setNote(comment.replyTo ? "Reply posted." : "Comment posted.");
    setComments((old) =>
      comment.replyTo ? merge(old ?? [], [comment]) : merge([comment], old ?? []),
    );
  }

  const item = (comment: Comment, onReply?: () => void) => (
    <CommentItem
      comment={comment}
      buildId={buildId}
      buildAuthorId={props.buildAuthorId}
      user={user}
      moderator={moderator}
      onReply={onReply}
      onDeleted={() => {
        setNote("Comment deleted.");
        setComments((old) => old?.filter((c) => c.id !== comment.id) ?? null);
      }}
      onModerated={load}
    />
  );

  return (
    <section aria-labelledby="comments-heading" className="hud mt-4 p-4">
      <h2 id="comments-heading" className="hud-title">
        Comments
      </h2>
      <div className="mt-3 max-w-3xl space-y-5">
        {!ready ? null : user ? (
          <CommentForm key={user.uid} user={user} buildId={buildId} onPosted={posted} />
        ) : (
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/community/${buildId}`)}`}
            className={plainButton}
          >
            Sign in to comment
          </Link>
        )}
        <p role="status" className="sr-only">
          {note}
        </p>
        <ErrorText>{failed}</ErrorText>
        {!comments ? (
          failed ? (
            <button type="button" onClick={load} className={plainButton}>
              Try again
            </button>
          ) : (
            <p className="text-sm text-slate-400">Loading comments…</p>
          )
        ) : comments.length === 0 ? (
          <p className="text-sm text-slate-400">No comments yet.</p>
        ) : (
          <ul className="space-y-5">
            {toThreads(comments).map(({ id, first, replies }) => (
              <li key={id} className="border-t border-slate-800 pt-4">
                {first ? (
                  item(first, user ? () => setReplyingTo(id) : undefined)
                ) : (
                  <p className="text-sm text-slate-400 italic">This comment was deleted.</p>
                )}
                {replies.length > 0 && (
                  <ul className="mt-3 space-y-4 border-l border-slate-700 pl-4">
                    {replies.map((r) => (
                      <li key={r.id}>{item(r)}</li>
                    ))}
                  </ul>
                )}
                {user && first && replyingTo === id && (
                  <div className="mt-3 pl-4">
                    <CommentForm
                      user={user}
                      buildId={buildId}
                      thread={first}
                      onPosted={posted}
                      onCancel={() => setReplyingTo(null)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <ErrorText>{more.error}</ErrorText>
        {next && (
          <button type="button" disabled={more.busy} onClick={showMore} className={plainButton}>
            {more.busy ? "Loading…" : "Show more comments"}
          </button>
        )}
      </div>
    </section>
  );
}

const textButton =
  "min-h-8 text-slate-400 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-60";

function CommentItem(props: {
  comment: Comment;
  buildId: string;
  buildAuthorId: string;
  user: User | null;
  /** The signed-in player's id if they're a moderator. */
  moderator: string | null;
  onReply?: () => void;
  onDeleted: () => void;
  onModerated: () => void;
}) {
  const { comment, buildId, buildAuthorId, user, moderator } = props;
  const { busy, error, run } = useAction();
  const [reporting, setReporting] = useState(false);
  const mine = user?.uid === comment.authorId;
  const canDelete = mine || moderator || user?.uid === buildAuthorId;

  const remove = () =>
    run(async () => {
      await (moderator ? removeComment : deleteComment)(buildId, comment.id);
      props.onDeleted();
    }, "Delete this comment?");

  return (
    <div className="text-sm">
      <p className="text-slate-400">
        <AuthorLink name={comment.authorName} />
        {comment.authorId === buildAuthorId && (
          <span className="ml-2 rounded border border-cyan-400/50 px-1.5 text-xs text-cyan-200">
            Author
          </span>
        )}
        <span className="ml-2 text-xs">{formatDate(comment.createdAt)}</span>
      </p>
      <p className="mt-1 leading-relaxed break-words whitespace-pre-line text-slate-200">
        {comment.text}
      </p>
      {user && (
        <div className="mt-1 flex flex-wrap items-baseline gap-x-4 text-xs">
          {props.onReply && (
            <button type="button" onClick={props.onReply} className={textButton}>
              Reply
            </button>
          )}
          {canDelete && (
            <button type="button" disabled={busy} onClick={remove} className={textButton}>
              Delete
            </button>
          )}
          {!mine && (
            <button type="button" onClick={() => setReporting(true)} className={textButton}>
              Report comment
            </button>
          )}
          {moderator && !mine && (
            <details>
              <summary className={`${textButton} cursor-pointer py-2`}>Moderate</summary>
              <div className="flex flex-wrap items-center gap-2 py-2">
                <PlayerButtons
                  uid={comment.authorId}
                  name={comment.authorName}
                  by={moderator}
                  onDone={props.onModerated}
                />
              </div>
            </details>
          )}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {reporting && user && (
        <ReportDialog
          user={user}
          buildId={buildId}
          commentId={comment.id}
          onClose={() => setReporting(false)}
        />
      )}
    </div>
  );
}
