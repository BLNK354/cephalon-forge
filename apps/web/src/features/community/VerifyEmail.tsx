"use client";

import { sendEmailVerification, type User } from "firebase/auth";
import { useState } from "react";
import { authErrorMessage } from "@/features/authentication/authErrors";
import { plainButton, primaryButton } from "./styles";
import { ErrorText } from "./ui";

/**
 * Reads the latest state from the server, then renews the sign-in token, because
 * the database rules look at the token.
 */
async function refreshVerified(user: User): Promise<boolean> {
  await user.reload();
  if (user.emailVerified) await user.getIdToken(true);
  return user.emailVerified;
}

/** Walks an email/password account through confirming its address. */
export function VerifyEmail(props: { user: User; purpose: string; onVerified: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm">
      <p>
        Verify your email address {props.purpose}. This keeps spam accounts out, and your email is
        never shown to anyone.
      </p>
      {sent && (
        <p role="status" className="text-emerald-300">
          Sent to {props.user.email}. Open the link in it, then come back here. It can take a few
          minutes, and may land in spam.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className={sent ? plainButton : primaryButton}
          onClick={() =>
            run(async () => {
              await sendEmailVerification(props.user);
              setSent(true);
            })
          }
        >
          {sent ? "Send again" : "Send verification email"}
        </button>
        <button
          type="button"
          disabled={busy}
          className={sent ? primaryButton : plainButton}
          onClick={() =>
            run(async () => {
              if (await refreshVerified(props.user)) props.onVerified();
              else setError("Not verified yet. Open the link in the email first.");
            })
          }
        >
          I&apos;ve verified it
        </button>
      </div>
    </div>
  );
}
