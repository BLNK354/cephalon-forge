"use client";

import Link from "next/link";
import { useState } from "react";
import type { BuildKind } from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { compareHref } from "@/features/compare/compareLink";
import { CopyBuildButton, type CopySource } from "./CopyBuildButton";
import { CopyLinkButton } from "./CopyLinkButton";
import { builderPath } from "./items";
import { LikeButton } from "./LikeButton";
import { ReportDialog } from "./ReportDialog";
import { plainButton } from "./styles";

/** Edit for the author; copying and reporting for everyone else. */
export function SharedBuildActions(props: {
  buildId: string;
  authorId: string;
  kind: BuildKind;
  /** The Warframe or weapon. */
  itemId: string;
  likeCount: number;
  source: CopySource;
}) {
  const { user, ready } = useAuth();
  const [reporting, setReporting] = useState(false);
  const path = `/community/${props.buildId}`;
  const builder = builderPath(props.kind, props.itemId);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <LikeButton buildId={props.buildId} authorId={props.authorId} likeCount={props.likeCount} />
      {!ready ? null : user?.uid === props.authorId ? (
        <Link href={`${builder}?build=${props.buildId}`} className={plainButton}>
          Edit build
        </Link>
      ) : user ? (
        <CopyBuildButton user={user} source={props.source} />
      ) : (
        <Link href={`/sign-in?next=${encodeURIComponent(path)}`} className={plainButton}>
          Sign in to copy or report
        </Link>
      )}
      <Link href={`${builder}?remix=${props.buildId}`} prefetch={false} className={plainButton}>
        Remix
      </Link>
      <Link href={compareHref(props.buildId, null)} prefetch={false} className={plainButton}>
        Compare
      </Link>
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
