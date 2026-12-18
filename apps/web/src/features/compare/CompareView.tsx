"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { GameArt } from "@/components/game/GameArt";
import { AuthorLink } from "@/features/community/AuthorLink";
import { artFolderFor, KIND_LABEL } from "@/features/community/items";
import { plainButton } from "@/features/community/styles";
import { ErrorText } from "@/features/community/ui";
import { renderComparison } from "./actions";
import { BuildPicker } from "./BuildPicker";
import { compareHref } from "./compareLink";
import { SideBadge } from "./SideBadge";
import { useSide, type Side, type SideBuild } from "./useSide";

/** `itemNames`: Warframe and weapon names by id. */
export function CompareView({ itemNames }: { itemNames: Record<string, string> }) {
  const params = useSearchParams();
  const refs = { a: params.get("a"), b: params.get("b") };
  const a = useSide(refs.a);
  const b = useSide(refs.b);
  const buildOf = (side: Side) => (side.kind === "ready" ? side.build : null);
  const [x, y] = [buildOf(a), buildOf(b)];

  return (
    <div className="mt-6 space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <SideCard
          letter="a"
          side={a}
          other={y}
          itemNames={itemNames}
          hrefFor={(ref) => compareHref(ref, refs.b)}
        />
        <SideCard
          letter="b"
          side={b}
          other={x}
          itemNames={itemNames}
          hrefFor={(ref) => compareHref(refs.a, ref)}
        />
      </div>
      {x && y && (
        <>
          <Link
            href={compareHref(refs.b, refs.a)}
            replace
            scroll={false}
            prefetch={false}
            className={plainButton}
          >
            Swap A and B
          </Link>
          {x.kind === y.kind ? (
            <Result a={x} b={y} />
          ) : (
            <p className="text-sm text-amber-200">
              A is a {KIND_LABEL[x.kind].toLowerCase()} build and B a{" "}
              {KIND_LABEL[y.kind].toLowerCase()} build. Only builds of the same kind can be
              compared: choose another one.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function SideCard(props: {
  letter: "a" | "b";
  side: Side;
  other: SideBuild | null;
  itemNames: Record<string, string>;
  hrefFor: (ref: string) => string;
}) {
  const { letter, side, other, itemNames, hrefFor } = props;
  const change = (text: string) => (
    <Link href={hrefFor("")} scroll={false} prefetch={false} className={plainButton}>
      {text}
    </Link>
  );
  const notice = (text: string, action?: ReactNode) => (
    <div className="space-y-3 text-sm text-slate-300">
      <p>{text}</p>
      <div className="flex flex-wrap gap-2">
        {action}
        {change("Choose another")}
      </div>
    </div>
  );

  let body: ReactNode;
  if (side.kind === "empty") {
    body = <BuildPicker other={other} itemNames={itemNames} hrefFor={hrefFor} />;
  } else if (side.kind === "loading") {
    body = (
      <p role="status" className="text-sm text-slate-400">
        Loading build…
      </p>
    );
  } else if (side.kind === "sign-in") {
    body = notice(
      "This is a saved build, which only its owner can open.",
      <SignInLink className={plainButton} />,
    );
  } else if (side.kind === "missing") {
    body = notice(
      side.mine
        ? "This saved build isn't in your account. It may have been deleted, or belong to someone else."
        : "This build isn't shared. The link may be wrong, or the author may have stopped sharing it.",
    );
  } else if (side.kind === "error") {
    body = notice(side.message);
  } else {
    const { build } = side;
    body = (
      <div className="flex items-center gap-3">
        <GameArt
          folder={artFolderFor(build.kind)}
          id={build.itemId}
          className="h-20 w-16 shrink-0 object-contain object-bottom"
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl leading-tight font-semibold break-words text-slate-50">
            <Link href={build.href} prefetch={false} className="hover:text-cyan-200">
              {build.name}
            </Link>
          </p>
          <p className="text-sm text-slate-400">
            {itemNames[build.itemId] ?? build.itemId} ·{" "}
            {build.mine ? (
              "your saved build"
            ) : (
              <>
                by <AuthorLink name={build.authorName} />
              </>
            )}
          </p>
        </div>
        {change("Change")}
      </div>
    );
  }
  return (
    <section aria-label={`Build ${letter.toUpperCase()}`} className="hud p-4">
      <div className="mb-3">
        <SideBadge side={letter} />
      </div>
      {body}
    </section>
  );
}

/** Comes back to the same two builds. */
function SignInLink({ className }: { className: string }) {
  const params = useSearchParams();
  return (
    <Link href={`/sign-in?next=${encodeURIComponent(`/compare?${params}`)}`} className={className}>
      Sign in
    </Link>
  );
}

/** Asks the server to calculate and draw the comparison. */
function Result({ a, b }: { a: SideBuild; b: SideBuild }) {
  const [drawn, setDrawn] = useState<{ a: SideBuild; b: SideBuild; view: ReactNode } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const input = ({ kind, itemId, configuration }: SideBuild) => ({
      kind,
      itemId,
      configuration,
    });
    renderComparison(input(a), input(b))
      .then((view) => {
        if (cancelled) return;
        setFailed(!view);
        setDrawn({ a, b, view });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [a, b, attempt]);

  if (failed) {
    return (
      <div className="space-y-3">
        <ErrorText>The comparison couldn&apos;t be loaded.</ErrorText>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
          className={plainButton}
        >
          Try again
        </button>
      </div>
    );
  }
  if (drawn?.a !== a || drawn.b !== b) {
    return (
      <p role="status" className="text-sm text-slate-400">
        Comparing…
      </p>
    );
  }
  return drawn.view;
}
