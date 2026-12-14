"use client";

import { useState, type FormEvent } from "react";
import { CodeField } from "@/features/community/CodeField";
import { plainButton, primaryButton } from "@/features/community/styles";
import { ErrorText } from "@/features/community/ui";
import { useAction } from "@/features/community/useAction";
import { CommunityError } from "@/services/community";
import { resetPassword, sendResetCode } from "@/services/emailCode";
import { Field, Step } from "./formParts";

/** Asks for the email, then for the code sent to it and a new password. */
export function ForgotPassword(props: {
  /** What was typed on the sign-in form. */
  email: string;
  onCancel: () => void;
  onReset: (email: string, password: string) => void;
}) {
  const { busy, error, run } = useAction();
  const [email, setEmail] = useState(props.email);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");

  const address = email.trim();

  const send = () =>
    run(async () => {
      setNote(null);
      await sendResetCode(address);
      if (sent) setNote("Asked for a new code. You can get one a minute, and 3 a day.");
      setSent(true);
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!sent) {
      send();
      return;
    }
    setNote(null);
    run(async () => {
      if (password !== repeat) throw new CommunityError("The two passwords don't match.");
      await resetPassword(address, code, password);
      props.onReset(address, password);
    });
  }

  return (
    <Step
      title={sent ? "Choose a new password" : "Forgot your password?"}
      intro={
        sent
          ? "The code works for 30 minutes, and may land in spam."
          : "We'll email you a 6-digit code to choose a new one."
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {sent ? (
          <>
            <p className="text-sm text-slate-300">
              If <strong className="break-words text-slate-100">{address}</strong> has an account,
              we&apos;ve sent it a code.
            </p>
            <CodeField label="Code from the email" value={code} onChange={setCode} />
            <Field
              id="new-password"
              label="New password"
              type="password"
              autoComplete="new-password"
              hint="At least 6 characters."
              value={password}
              onChange={setPassword}
            />
            <Field
              id="repeat-new-password"
              label="Repeat new password"
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={setRepeat}
            />
          </>
        ) : (
          <Field
            id="reset-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
          />
        )}
        {note && (
          <p role="status" className="text-sm text-slate-300">
            {note}
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        {sent ? (
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || code.length < 6} className={primaryButton}>
              {busy ? "One moment…" : "Save password"}
            </button>
            <button type="button" disabled={busy} className={plainButton} onClick={send}>
              Send a new code
            </button>
          </div>
        ) : (
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? "Sending…" : "Send code"}
          </button>
        )}
      </form>
      <button
        type="button"
        onClick={props.onCancel}
        className="mt-6 text-sm text-cyan-300 hover:underline"
      >
        Back to sign in
      </button>
    </Step>
  );
}
