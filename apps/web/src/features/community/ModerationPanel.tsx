"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { REPORT_REASONS } from "@cephalon-forge/shared";
import { communityErrorMessage } from "@/services/community";
import {
  closeReports,
  listBlocks,
  listReported,
  removeBlock,
  removeComment,
  type Block,
  type Reported,
} from "@/services/moderation";
import { AuthorLink } from "./AuthorLink";
import { formatDate } from "./dates";
import { PlayerButtons, RemoveBuildButton } from "./ModeratorTools";
import { dangerButton, plainButton } from "./styles";
import { ErrorText } from "./ui";
import { useAction } from "./useAction";
import { useModerator } from "./useModerator";

export function ModerationPanel() {
  const by = useModerator();
  if (by === undefined) return <p className="text-slate-400">Loading…</p>;
  if (!by) {
    return (
      <p className="text-slate-300">
        This page is for moderators. If you are one,{" "}
        <Link href="/sign-in?next=/moderation" className="text-cyan-300 hover:underline">
          sign in
        </Link>{" "}
        with your moderator account and verify its email on your{" "}
        <Link href="/profile" className="text-cyan-300 hover:underline">
          profile
        </Link>
        .
      </p>
    );
  }
  return <Lists key={by} by={by} />;
}

function Lists({ by }: { by: string }) {
  const [data, setData] = useState<{ reported: Reported[]; blocks: Block[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      Promise.all([listReported(), listBlocks()])
        .then(([reported, blocks]) => {
          setData({ reported, blocks });
          setError(null);
        })
        .catch((err) => setError(communityErrorMessage(err))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return error ? <ErrorText>{error}</ErrorText> : <p className="text-slate-400">Loading…</p>;
  }
  return (
    <div className="space-y-8">
      <ErrorText>{error}</ErrorText>
      <section aria-labelledby="reports-heading">
        <h2 id="reports-heading" className="text-lg font-semibold text-slate-100">
          Open reports
        </h2>
        {data.reported.length === 0 ? (
          <p className="mt-2 text-slate-300">No open reports.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.reported.map((r) => (
              <ReportedItem key={r.commentId ?? r.buildId} item={r} by={by} onDone={load} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="blocks-heading">
        <h2 id="blocks-heading" className="text-lg font-semibold text-slate-100">
          Blocked players and removed builds
        </h2>
        {data.blocks.length === 0 ? (
          <p className="mt-2 text-slate-300">None.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-800">
            {data.blocks.map((b) => (
              <BlockedItem key={b.id} item={b} onDone={load} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ReportedItem(props: { item: Reported; by: string; onDone: () => void }) {
  const { buildId, commentId, text, build, authorId, authorName, reports } = props.item;
  const { by, onDone } = props;
  const { busy, error, run } = useAction();
  const act = (action: () => Promise<void>, warning?: string) =>
    run(async () => {
      await action();
      onDone();
    }, warning);
  return (
    <li className="hud p-4 text-sm">
      <h3 className="font-display text-xl font-semibold break-words text-slate-50">
        {commentId && "Comment on "}
        {build ? (
          <Link
            href={`/community/${buildId}`}
            prefetch={false}
            className="hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            {build.name}
          </Link>
        ) : commentId ? (
          "a build no longer shared"
        ) : (
          "No longer shared"
        )}
      </h3>
      {authorId ? (
        <p className="text-slate-400">
          by <AuthorLink name={authorName} />
        </p>
      ) : (
        commentId && <p className="text-slate-400">The comment was deleted.</p>
      )}
      {text && (
        <blockquote className="mt-2 max-w-prose border-l-2 border-slate-600 pl-3 break-words whitespace-pre-line text-slate-100">
          {text}
        </blockquote>
      )}
      <ul className="mt-3 space-y-2">
        {reports.map((r) => (
          <li key={r.id} className="text-slate-200">
            <strong className="font-medium">{REPORT_REASONS[r.reason]}</strong>{" "}
            <span className="text-slate-400">{formatDate(r.createdAt)}</span>
            {r.details && <p className="break-words whitespace-pre-line">{r.details}</p>}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => act(() => closeReports(buildId, commentId))}
          className={plainButton}
        >
          {authorId ? "Nothing wrong" : "Close reports"}
        </button>
        {commentId && authorId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => removeComment(buildId, commentId), "Delete this comment?")}
            className={dangerButton}
          >
            Delete comment
          </button>
        )}
        {!commentId && build && (
          <RemoveBuildButton buildId={buildId} buildName={build.name} by={by} onDone={onDone} />
        )}
        {authorId && <PlayerButtons uid={authorId} name={authorName} by={by} onDone={onDone} />}
        <ErrorText>{error}</ErrorText>
      </div>
    </li>
  );
}

function BlockedItem({ item, onDone }: { item: Block; onDone: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-40">
        <p className="break-words text-slate-100">{item.label}</p>
        <p className="text-xs text-slate-400">
          {item.kind === "player" ? "Player" : "Build"}
          {item.createdAt > 0 && ` · ${formatDate(item.createdAt)}`}
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        aria-label={`Allow ${item.label} again`}
        onClick={() =>
          run(async () => {
            await removeBlock(item.id);
            onDone();
          }, `Allow "${item.label}" again?`)
        }
        className={plainButton}
      >
        Allow again
      </button>
      <ErrorText>{error}</ErrorText>
    </li>
  );
}
