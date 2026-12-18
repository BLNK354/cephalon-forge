"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { getMySavedBuild } from "@/services/builds";
import { builderHref } from "./builderHref";

/** /builds/[id]: finds the build's Warframe or weapon and opens it in the builder. */
export function OpenSavedBuild() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!ready || !user) return;
    getMySavedBuild(id).then((build) => {
      if (build) router.replace(builderHref(build));
      else setMissing(true);
    });
  }, [id, ready, user, router]);

  if (ready && !user) {
    return (
      <p className="text-slate-300">
        <Link
          href={`/sign-in?next=${encodeURIComponent(`/builds/${id}`)}`}
          className="text-cyan-300 hover:underline"
        >
          Sign in
        </Link>{" "}
        to open this build.
      </p>
    );
  }
  if (missing) {
    return (
      <p className="text-slate-300" role="alert">
        This build doesn&apos;t exist or isn&apos;t yours.{" "}
        <Link href="/builds" className="text-cyan-300 hover:underline">
          My builds
        </Link>
      </p>
    );
  }
  return (
    <p className="text-slate-400" role="status">
      Opening build…
    </p>
  );
}
