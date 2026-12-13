"use client";

import type { User } from "firebase/auth";
import Link from "next/link";
import { useDisplayName } from "./useDisplayName";

/** The player's public name, with the way to change it. Nothing until they've chosen one. */
export function PublicName({ user }: { user: User }) {
  const { name } = useDisplayName(user);
  if (!name) return null;
  return (
    <p className="text-sm text-slate-300">
      You share builds as <strong className="text-slate-50">{name}</strong>.{" "}
      <Link
        href="/profile"
        className="text-cyan-300 underline focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        Change name
      </Link>
    </p>
  );
}
