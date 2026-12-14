"use client";

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type FormEvent, type ReactNode } from "react";
import { DisplayNameForm } from "@/features/community/DisplayNameForm";
import { VerifyEmail } from "@/features/community/VerifyEmail";
import { getFirebase } from "@/lib/firebase/client";
import { checkNameFree, CommunityError } from "@/services/community";
import { sendEmailCode } from "@/services/emailCode";
import { useAuth } from "./AuthProvider";
import { authErrorMessage } from "./authErrors";

/** Only same-site paths are allowed as a post-sign-in destination. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/builds";
}

const EMPTY = { name: "", email: "", password: "", repeat: "" };

/** Signing in, or signing up: name, email and password, then the code from the email. */
export function SignInForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { user, ready } = useAuth();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [fields, setFields] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  // The name typed at sign-up was taken before the email was verified.
  const [needsName, setNeedsName] = useState(false);

  useEffect(() => {
    if (ready && user?.emailVerified && !needsName) router.replace(next);
  }, [ready, user, needsName, next, router]);

  // Next keeps this page in memory after leaving it; don't keep the password too.
  useLayoutEffect(
    () => () => {
      setFields(EMPTY);
      setMode("sign-in");
      setError(null);
      setCodeSent(false);
      setNeedsName(false);
    },
    [],
  );

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof CommunityError ? err.message : authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function signUp() {
    if (fields.password !== fields.repeat) {
      throw new CommunityError("The two passwords don't match.");
    }
    const displayName = await checkNameFree(fields.name);
    const { auth } = getFirebase();
    const created = await createUserWithEmailAndPassword(auth, fields.email, fields.password);
    // Only verified accounts can hold a public name, so it waits here until then.
    await updateProfile(created.user, { displayName });
    try {
      await sendEmailCode(created.user);
      setCodeSent(true);
    } catch {
      // The next step has a button to send it, and shows what went wrong.
    }
    setFields(EMPTY);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    run(() =>
      mode === "sign-in"
        ? signInWithEmailAndPassword(getFirebase().auth, fields.email, fields.password)
        : signUp(),
    );
  }

  if (user && needsName) {
    return (
      <Step title="Choose another name" intro="Your email is verified, but that name is taken.">
        <DisplayNameForm uid={user.uid} current={null} onSaved={() => router.replace(next)} />
      </Step>
    );
  }
  if (user && !user.emailVerified && !busy) {
    return (
      <Step title="Verify your email" intro="One last step to finish your account.">
        <VerifyEmail
          key={user.uid}
          user={user}
          purpose="to finish your account"
          sent={codeSent}
          onVerified={(name) => {
            if (!name && user.displayName) setNeedsName(true);
            else router.replace(next);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setCodeSent(false);
            signOut(getFirebase().auth);
          }}
          className="mt-6 text-sm text-cyan-300 hover:underline"
        >
          Use a different account
        </button>
      </Step>
    );
  }

  const field = (id: keyof typeof EMPTY) => ({
    id,
    value: fields[id],
    onChange: (value: string) => setFields((f) => ({ ...f, [id]: value })),
  });
  const signingUp = mode === "sign-up";

  return (
    <Step
      title={signingUp ? "Create your account" : "Sign in"}
      intro="Save and share builds. Saved builds are private until you share them."
    >
      <div className="space-y-6">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => signInWithPopup(getFirebase().auth, new GoogleAuthProvider()))}
          className="flex min-h-11 w-full items-center justify-center rounded-md border border-slate-600 bg-slate-900 px-4 font-medium text-slate-100 hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-500" aria-hidden="true">
          <span className="h-px flex-1 bg-slate-800" />
          or use email
          <span className="h-px flex-1 bg-slate-800" />
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {signingUp && (
            <Field
              {...field("name")}
              label="Profile name"
              autoComplete="nickname"
              maxLength={24}
              hint="Shown on builds you share. 3 to 24 letters, numbers, dots, dashes or underscores."
            />
          )}
          <Field {...field("email")} label="Email" type="email" autoComplete="email" />
          <Field
            {...field("password")}
            label="Password"
            type="password"
            autoComplete={signingUp ? "new-password" : "current-password"}
            hint={signingUp ? "At least 6 characters." : undefined}
          />
          {signingUp && (
            <Field
              {...field("repeat")}
              label="Repeat password"
              type="password"
              autoComplete="new-password"
            />
          )}

          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-md bg-cyan-400 px-4 font-medium text-slate-950 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60"
          >
            {signingUp ? (busy ? "Creating account…" : "Create account") : "Sign in"}
          </button>
        </form>

        <p className="text-sm text-slate-400">
          {signingUp ? "Already have an account? " : "New here? "}
          <button
            type="button"
            onClick={() => {
              setMode(signingUp ? "sign-in" : "sign-up");
              setError(null);
            }}
            className="text-cyan-300 hover:underline"
          >
            {signingUp ? "Sign in instead" : "Create an account"}
          </button>
        </p>
      </div>
    </Step>
  );
}

function Step(props: { title: string; intro: string; children: ReactNode }) {
  return (
    <>
      <h1 className="text-2xl font-semibold text-slate-50">{props.title}</h1>
      <p className="mt-2 text-sm text-slate-400">{props.intro}</p>
      <div className="mt-8">{props.children}</div>
    </>
  );
}

function Field(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  type?: string;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={props.id} className="text-sm font-medium text-slate-300">
        {props.label}
      </label>
      <input
        id={props.id}
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        maxLength={props.maxLength}
        required
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-describedby={props.hint && `${props.id}-hint`}
        className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-cyan-400 focus:outline-none"
      />
      {props.hint && (
        <p id={`${props.id}-hint`} className="mt-1 text-xs text-slate-400">
          {props.hint}
        </p>
      )}
    </div>
  );
}
