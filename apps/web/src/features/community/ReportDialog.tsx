"use client";

import { useEffect, useState, type FormEvent } from "react";
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason } from "@cephalon-forge/shared";
import type { User } from "firebase/auth";
import { communityErrorMessage, hasReported, sendReport } from "@/services/community";
import { fieldClass, primaryButton } from "./styles";
import { Dialog, ErrorText } from "./ui";
import { VerifyEmail } from "./VerifyEmail";

export function ReportDialog(props: {
  user: User;
  buildId: string;
  /** Reports this comment under the build instead of the build. */
  commentId?: string;
  onClose: () => void;
}) {
  const { user, buildId, commentId } = props;
  const [verified, setVerified] = useState(user.emailVerified);
  const [state, setState] = useState<"loading" | "form" | "busy" | "sent">("loading");
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    hasReported(user.uid, { buildId, commentId })
      .then((sent) => !cancelled && setState(sent ? "sent" : "form"))
      .catch(() => !cancelled && setState("form"));
    return () => {
      cancelled = true;
    };
  }, [user, buildId, commentId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Choose a reason.");
      return;
    }
    setState("busy");
    setError(null);
    try {
      await sendReport(user.uid, { buildId, ...(commentId && { commentId }) }, reason, details);
      setState("sent");
    } catch (err) {
      setError(communityErrorMessage(err));
      setState("form");
    }
  }

  // Only builds have a description.
  const reasons = Object.entries(REPORT_REASONS).filter(
    ([id]) => !commentId || id !== "misleading",
  );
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
          {reasons.map(([id, label]) => (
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
    <Dialog title={commentId ? "Report this comment" : "Report this build"} onClose={props.onClose}>
      {body}
    </Dialog>
  );
}
