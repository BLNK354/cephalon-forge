"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { REPORT_REASONS } from "@cephalon-forge/shared";
import { communityErrorMessage } from "@/services/community";
import {
  closeReports,
  listBlocks,
  listReportedBuilds,
  removeBlock,
  type Block,
  type ReportedBuild,
} from "@/services/moderation";
import { AuthorLink } from "./AuthorLink";
import { formatDate } from "./dates";
import { RemovalButtons } from "./ModeratorTools";
import { plainButton } from "./styles";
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
  const [data, setData] = useState<{ builds: ReportedBuild[]; blocks: Block[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      Promise.all([listReportedBuilds(), listBlocks()])
        .then(([builds, blocks]) => {
          setData({ builds, blocks });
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
        {data.builds.length === 0 ? (
          <p className="mt-2 text-slate-300">No open reports.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.builds.map((b) => (
              <ReportedItem key={b.buildId} item={b} by={by} onDone={load} />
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

function ReportedItem(props: { item: ReportedBuild; by: string; onDone: () => void }) {
  const { buildId, build, authorName, reports } = props.item;
  const { busy, error, run } = useAction();
  return (
    <li className="hud p-4 text-sm">
      <h3 className="font-display text-xl font-semibold break-words text-slate-50">
        {build ? (
          <Link
            href={`/community/${buildId}`}
            prefetch={false}
            className="hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            {build.name}
          </Link>
        ) : (
          "No longer shared"
        )}
      </h3>
      {build && (
        <p className="text-slate-400">
          by <AuthorLink name={authorName} />
        </p>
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
          onClick={() =>
            run(async () => {
              await closeReports(buildId);
              props.onDone();
            })
          }
          className={plainButton}
        >
          {build ? "Nothing wrong" : "Close reports"}
        </button>
        {build && (
          <RemovalButtons
            buildId={buildId}
            buildName={build.name}
            authorId={build.authorId}
            authorName={authorName}
            by={props.by}
            onDone={props.onDone}
          />
        )}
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
          }, `Allow "${item.label}" to be shared again?`)
        }
        className={plainButton}
      >
        Allow again
      </button>
      <ErrorText>{error}</ErrorText>
    </li>
  );
}
