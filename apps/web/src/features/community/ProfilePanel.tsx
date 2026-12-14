"use client";

import type { User } from "firebase/auth";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { DisplayNameForm } from "./DisplayNameForm";
import { plainButton } from "./styles";
import { ErrorText } from "./ui";
import { useDisplayName } from "./useDisplayName";
import { useModerator } from "./useModerator";
import { VerifyEmail } from "./VerifyEmail";

/** Keyed by account, so one account's name is never shown to the next. */
export function ProfilePanel() {
  const { user, ready } = useAuth();
  const moderator = useModerator();
  if (!ready) return <p className="text-slate-400">Loading…</p>;
  if (!user) {
    return (
      <p className="text-slate-300">
        <Link href="/sign-in?next=/profile" className="text-cyan-300 hover:underline">
          Sign in
        </Link>{" "}
        to see your profile.
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <PublicNameCard key={user.uid} user={user} />
      <section aria-labelledby="account-heading" className="hud p-4">
        <h2 id="account-heading" className="text-sm font-semibold text-slate-200">
          Account
        </h2>
        <p className="mt-2 text-sm break-words text-slate-300">{user.email}</p>
        <p className="mt-1 text-xs text-slate-400">Only you can see your email.</p>
        {moderator && (
          <Link href="/moderation" className={`mt-3 ${plainButton}`}>
            Moderation
          </Link>
        )}
      </section>
    </div>
  );
}

function PublicNameCard({ user }: { user: User }) {
  const { name, setName, error } = useDisplayName(user);
  // This page can be in memory from before the email was verified during sign-up.
  const [justVerified, setJustVerified] = useState(false);
  const verified = justVerified || user.emailVerified;
  const [editing, setEditing] = useState(false);
  const [changed, setChanged] = useState(false);

  let body;
  if (name === undefined) {
    body = error ? <ErrorText>{error}</ErrorText> : <p role="status">Loading…</p>;
  } else if (name && !editing) {
    body = (
      <>
        <p className="font-display text-3xl font-semibold break-words text-slate-50">{name}</p>
        {changed && (
          <p role="status" className="mt-1 text-emerald-300">
            Saved. Your shared builds and comments show this name now.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing(true)} className={plainButton}>
            Change name
          </button>
          <Link href={`/players/${name}`} prefetch={false} className={plainButton}>
            View public page
          </Link>
        </div>
      </>
    );
  } else if (!verified) {
    body = (
      <VerifyEmail
        user={user}
        purpose="to choose a public name"
        onVerified={(n) => {
          setName(n);
          setJustVerified(true);
        }}
      />
    );
  } else {
    body = (
      <DisplayNameForm
        uid={user.uid}
        current={name}
        onSaved={(n) => {
          setName(n);
          setEditing(false);
          setChanged(true);
        }}
        onCancel={name ? () => setEditing(false) : undefined}
      />
    );
  }
  return (
    <section aria-labelledby="name-heading" className="hud p-4 text-sm text-slate-300">
      <h2 id="name-heading" className="mb-3 font-semibold text-slate-200">
        Author name
      </h2>
      {body}
    </section>
  );
}
