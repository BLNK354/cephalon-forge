"use client";

import type { User } from "firebase/auth";
import { useState, type FormEvent } from "react";
import { checkEmailCode, finishVerifying, sendEmailCode } from "@/services/emailCode";
import { fieldClass, plainButton, primaryButton } from "./styles";
import { ErrorText } from "./ui";
import { useAction } from "./useAction";

/** Walks an email/password account through confirming its address with a 6-digit code. */
export function VerifyEmail(props: {
  user: User;
  /** Why it's needed, e.g. "to like builds". */
  purpose: string;
  /** A code is already on its way, so start by asking for it. */
  sent?: boolean;
  /** Gets the player's public name, or null if they have none yet. */
  onVerified: (name: string | null) => void;
}) {
  const { user } = props;
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(props.sent ?? false);
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const finish = async () => props.onVerified(await finishVerifying(user));

  const send = () =>
    run(async () => {
      setNote(null);
      const { verified, wait } = await sendEmailCode(user);
      if (verified) return finish();
      if (wait) setNote(`We just sent you a code. You can ask for another in ${wait} seconds.`);
      else {
        setCode("");
        if (sent) setNote("Sent a new code. Older ones don't work any more.");
      }
      setSent(true);
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    setNote(null);
    run(async () => {
      await checkEmailCode(user, code);
      await finish();
    });
  }

  if (!sent) {
    return (
      <div className="space-y-4 text-sm">
        <p>
          Verify your email address {props.purpose}. We&apos;ll send a 6-digit code to{" "}
          <strong className="break-words text-slate-100">{user.email}</strong>. Your email is never
          shown to anyone.
        </p>
        <ErrorText>{error}</ErrorText>
        <button type="button" disabled={busy} className={primaryButton} onClick={send}>
          {busy ? "Sending…" : "Send code"}
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4 text-sm" noValidate>
      <p>
        Enter the 6-digit code we sent to{" "}
        <strong className="break-words text-slate-100">{user.email}</strong>. It works for 30
        minutes, and may land in spam.
      </p>
      <div>
        <label htmlFor="email-code" className="font-medium text-slate-300">
          Verification code
        </label>
        <input
          id="email-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          className={`${fieldClass} text-center font-mono !text-2xl tracking-[0.4em]`}
        />
      </div>
      {note && (
        <p role="status" className="text-slate-300">
          {note}
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || code.length < 6} className={primaryButton}>
          {busy ? "One moment…" : "Verify"}
        </button>
        <button type="button" disabled={busy} className={plainButton} onClick={send}>
          Send a new code
        </button>
      </div>
    </form>
  );
}
