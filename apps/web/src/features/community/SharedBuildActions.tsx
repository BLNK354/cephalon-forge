"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason } from "@cephalon-forge/shared";
import type { User } from "firebase/auth";
import { useAuth } from "@/features/authentication/AuthProvider";
import { communityErrorMessage, hasReported, reportBuild } from "@/services/community";
import { CopyBuildButton, type CopySource } from "./CopyBuildButton";
import { CopyLinkButton } from "./CopyLinkButton";
import { LikeButton } from "./LikeButton";
import { fieldClass, plainButton, primaryButton } from "./styles";
import { Dialog, ErrorText } from "./ui";
import { VerifyEmail } from "./VerifyEmail";

/** Edit for the author; copying and reporting for everyone else. */
export function SharedBuildActions(props: {
  buildId: string;
  authorId: string;
  warframeId: string;
  likeCount: number;
  source: CopySource;
}) {
  const { user, ready } = useAuth();
  const [reporting, setReporting] = useState(false);
  const path = `/community/${props.buildId}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <LikeButton buildId={props.buildId} authorId={props.authorId} likeCount={props.likeCount} />
      {!ready ? null : user?.uid === props.authorId ? (
        <Link href={`/builder/${props.warframeId}?build=${props.buildId}`} className={plainButton}>
          Edit build
        </Link>
      ) : user ? (
        <CopyBuildButton user={user} source={props.source} />
      ) : (
        <Link href={`/sign-in?next=${encodeURIComponent(path)}`} className={plainButton}>
          Sign in to copy or report
        </Link>
      )}
      <CopyLinkButton path={path} />
      {user && user.uid !== props.authorId && (
        <button type="button" onClick={() => setReporting(true)} className={plainButton}>
          Report
        </button>
      )}
      {reporting && user && (
        <ReportDialog user={user} buildId={props.buildId} onClose={() => setReporting(false)} />
      )}
    </div>
  );
}

function ReportDialog(props: { user: User; buildId: string; onClose: () => void }) {
  const { user, buildId } = props;
  const [verified, setVerified] = useState(user.emailVerified);
  const [state, setState] = useState<"loading" | "form" | "busy" | "sent">("loading");
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    hasReported(user.uid, buildId)
      .then((sent) => !cancelled && setState(sent ? "sent" : "form"))
      .catch(() => !cancelled && setState("form"));
    return () => {
      cancelled = true;
    };
  }, [user, buildId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Choose a reason.");
      return;
    }
    setState("busy");
    setError(null);
    try {
      await reportBuild(user.uid, buildId, reason, details);
      setState("sent");
    } catch (err) {
      setError(communityErrorMessage(err));
      setState("form");
    }
  }

  let body;
  if (state === "loading") body = <p role="status">Loading…</p>;
  else if (state === "sent")
    body = (
      <p role="status" className="text-sm text-emerald-300">
        Thanks, your report is in. We&apos;ll look at it.
      </p>
    );
  else if (!verified)
    body = (
      <VerifyEmail user={user} purpose="to send a report" onVerified={() => setVerified(true)} />
    );
  else
    body = (
      <form onSubmit={submit} className="space-y-4 text-sm">
        <fieldset className="space-y-2">
          <legend className="font-medium text-slate-300">What&apos;s wrong with it?</legend>
          {Object.entries(REPORT_REASONS).map(([id, label]) => (
            <label key={id} className="flex min-h-9 items-center gap-3">
              <input
                type="radio"
                name="reason"
                checked={reason === id}
                onChange={() => setReason(id as ReportReason)}
                className="accent-cyan-400"
              />
              {label}
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="report-details" className="font-medium text-slate-300">
            Details <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <textarea
            id="report-details"
            rows={3}
            maxLength={REPORT_DETAILS_MAX}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className={fieldClass}
          />
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" disabled={state === "busy"} className={primaryButton}>
          {state === "busy" ? "Sending…" : "Send report"}
        </button>
      </form>
    );

  return (
    <Dialog title="Report this build" onClose={props.onClose}>
      {body}
    </Dialog>
  );
}
