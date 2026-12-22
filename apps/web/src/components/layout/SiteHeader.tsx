import Link from "next/link";
import { PRODUCT_NAME } from "@cephalon-forge/shared";
import { SiteNav } from "./SiteNav";

export function SiteHeader() {
  return (
    <header className="relative z-40 border-b border-slate-800 bg-[#05080e]/80 px-4 py-3 backdrop-blur sm:px-6">
      {/* A gold tick under the logo, like the panels below. */}
      <span
        aria-hidden="true"
        className="absolute bottom-[-1px] left-4 h-0.5 w-12 bg-[var(--gold)] opacity-70 sm:left-6"
      />
      {/* The menus open below the header, lined up with its right edge. */}
      <div className="relative mx-auto flex max-w-[110rem] items-center justify-between gap-4">
        <Link
          href="/"
          className="font-display text-base leading-none font-semibold tracking-[0.2em] whitespace-nowrap text-cyan-300 uppercase sm:text-lg sm:tracking-[0.3em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        >
          {PRODUCT_NAME}
        </Link>
        <SiteNav />
      </div>
    </header>
  );
}
