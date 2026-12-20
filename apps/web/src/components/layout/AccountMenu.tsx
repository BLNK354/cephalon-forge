"use client";

import { signOut } from "firebase/auth";
import Link from "next/link";
import { useAuth } from "@/features/authentication/AuthProvider";
import { getFirebase } from "@/lib/firebase/client";

const link =
  "text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300";

export function AccountMenu() {
  const { user, ready } = useAuth();
  if (!ready) return <span className="w-14" aria-hidden="true" />;

  if (!user) {
    return (
      <Link href="/sign-in" className={link}>
        Sign in
      </Link>
    );
  }

  return (
    <>
      <Link href="/builds" className={link}>
        My builds
      </Link>
      <Link href="/loadouts" className={link}>
        Loadouts
      </Link>
      <Link href="/profile" className={link}>
        Profile
      </Link>
      <button
        type="button"
        onClick={() => signOut(getFirebase().auth)}
        title={user.email ?? undefined}
        className={link}
      >
        Sign out
      </button>
    </>
  );
}
