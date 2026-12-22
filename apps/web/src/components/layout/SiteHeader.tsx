import Link from "next/link";
import { PRODUCT_NAME } from "@cephalon-forge/shared";
import { AccountMenu } from "./AccountMenu";

export function SiteHeader() {
  return (
    <header className="border-b border-slate-800 px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-[110rem] items-center justify-between">
        <Link
          href="/"
          className="font-mono text-sm font-semibold tracking-[0.25em] text-cyan-300 uppercase focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        >
          {PRODUCT_NAME}
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
          <Link
            href="/warframes"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Warframes
          </Link>
          <Link
            href="/weapons"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Weapons
          </Link>
          <Link
            href="/companions"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Companions
          </Link>
          <Link
            href="/archwings"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Archwings
          </Link>
          <Link
            href="/archwings#necramechs"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Necramechs
          </Link>
          <Link
            href="/archwings#k-drives"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            K-Drives
          </Link>
          <Link
            href="/operator"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Operator
          </Link>
          <Link
            href="/builder/railjack/railjack"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Railjack
          </Link>
          <Link
            href="/builder"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Builder
          </Link>
          <Link
            href="/community"
            className="text-sm text-slate-300 hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
          >
            Community
          </Link>
          <AccountMenu />
          <span className="hidden rounded border border-slate-700 px-2 py-0.5 font-mono text-xs text-slate-400 lg:inline">
            V0.6 · in development
          </span>
        </nav>
      </div>
    </header>
  );
}
