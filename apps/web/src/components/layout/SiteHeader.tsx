import Link from "next/link";
import { PRODUCT_NAME } from "@cephalon-forge/shared";

export function SiteHeader() {
  return (
    <header className="border-b border-slate-800 px-6 py-4">
      <div className="mx-auto flex max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="font-mono text-sm font-semibold tracking-[0.25em] text-cyan-300 uppercase focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        >
          {PRODUCT_NAME}
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5">
          <Link
            href="/warframes"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Warframes
          </Link>
          <Link
            href="/builder"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Builder
          </Link>
          <span className="hidden rounded border border-slate-700 px-2 py-0.5 font-mono text-xs text-slate-400 sm:inline">
            V0.1 · in development
          </span>
        </nav>
      </div>
    </header>
  );
}
