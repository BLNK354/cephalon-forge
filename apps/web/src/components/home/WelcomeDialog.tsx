"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { DiscordLink } from "@/components/layout/DiscordLink";
import { DISCORD_INVITE } from "@/lib/contact";

/** Set for the rest of the browser visit once the note has shown, so it shows once per visit. */
const SEEN_KEY = "cephalon-forge:welcome-seen";

/** A short note from the site's maker, shown in the middle of the home page on each visit. */
export function WelcomeDialog() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN_KEY) === "1") return;
      // Marked as soon as it shows: the close event comes later, and may never come if the
      // player leaves the page first.
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage can be blocked; then it shows on every visit to the home page.
    }
    dialog.current?.showModal();
  }, []);

  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      aria-labelledby="welcome-heading"
      // A click on the dimmed backdrop lands on the dialog itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="welcome-dialog hud m-auto w-[min(34rem,calc(100vw-2rem))] p-0 text-slate-200 [background:#070c14]"
    >
      <div className="p-6 sm:p-8">
        <p className="eyebrow">A note from the maker</p>
        <h2
          id="welcome-heading"
          className="mt-3 font-display text-3xl font-semibold tracking-[0.08em] text-slate-50 uppercase"
        >
          Welcome, Tenno
        </h2>
        <div className="mt-4 space-y-3 text-[0.95rem] leading-relaxed text-slate-300">
          <p>
            I built Cephalon Forge because putting loadouts together has never come easily to me,
            and I got tired of pausing YouTube guides every time I wanted to try a new build. I
            wanted one place that does the maths for me and explains why a build works.
          </p>
          <p>
            It&apos;s still a work in progress, and it isn&apos;t perfect yet. Some numbers may be
            off, and some game mechanics aren&apos;t covered. If you spot a mistake, have an idea,
            or know the mechanics well, I&apos;d really appreciate your feedback and suggestions.
            {DISCORD_INVITE && " You can reach me any time on my Discord server."}
          </p>
          <p className="text-slate-400">Thanks for stopping by, and happy building.</p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/builder" onClick={close} className="btn-primary">
            Start building
          </Link>
          <DiscordLink onClick={close} className="btn-secondary">
            Join my Discord
          </DiscordLink>
          <button type="button" onClick={close} className="btn-secondary">
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
