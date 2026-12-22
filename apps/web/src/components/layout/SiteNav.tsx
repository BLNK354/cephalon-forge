"use client";

import { signOut } from "firebase/auth";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { ARSENAL } from "@/lib/arsenal";
import { getFirebase } from "@/lib/firebase/client";
import { DiscordLink } from "./DiscordLink";

const MAIN = [
  { href: "/builder", label: "Builder" },
  { href: "/community", label: "Community" },
];

const ACCOUNT = [
  { href: "/builds", label: "My builds" },
  { href: "/loadouts", label: "Loadouts" },
  { href: "/profile", label: "Profile" },
];

type Menu = "arsenal" | "account" | "phone";

const navLink =
  "font-display text-[0.95rem] font-semibold tracking-[0.12em] whitespace-nowrap text-slate-300 uppercase hover:text-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300";
const menuItem =
  "block px-3 py-2 hover:bg-cyan-300/10 focus-visible:bg-cyan-300/10 focus-visible:outline-none";

/** The header's links: an Arsenal menu, the main pages and the account, or one menu on phones. */
export function SiteNav() {
  const { user, ready } = useAuth();
  const [open, setOpen] = useState<Menu | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const close = () => setOpen(null);
  const toggle = (menu: Menu) => setOpen((now) => (now === menu ? null : menu));

  // Escape or a click elsewhere closes whichever menu is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    const onClick = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={root} className="flex items-center gap-3 sm:gap-5">
      <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
        <div>
          <button
            type="button"
            aria-expanded={open === "arsenal"}
            aria-controls="arsenal-menu"
            onClick={() => toggle("arsenal")}
            className={`${navLink} inline-flex items-center gap-1`}
          >
            Arsenal
            <Chevron open={open === "arsenal"} />
          </button>
          {open === "arsenal" && (
            <div
              id="arsenal-menu"
              className="hud absolute top-full right-0 z-50 mt-3 grid w-[34rem] max-w-[calc(100vw-2rem)] grid-cols-2 gap-1 p-2 [background:#070c14]"
            >
              {ARSENAL.map((item) => (
                <Link key={item.href} href={item.href} onClick={close} className={menuItem}>
                  <span className="block font-display text-base font-semibold tracking-[0.08em] text-slate-100 uppercase">
                    {item.label}
                  </span>
                  <span className="block text-xs text-slate-400">{item.hint}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
        {MAIN.map((item) => (
          <Link key={item.href} href={item.href} className={navLink}>
            {item.label}
          </Link>
        ))}
        <DiscordLink className={navLink}>Discord</DiscordLink>
      </nav>

      {!ready ? (
        <span className="w-14" aria-hidden="true" />
      ) : !user ? (
        <Link href="/sign-in" className={navLink}>
          Sign in
        </Link>
      ) : (
        <div className="relative">
          <button
            type="button"
            aria-expanded={open === "account"}
            aria-controls="account-menu"
            title={user.email ?? undefined}
            onClick={() => toggle("account")}
            className={`${navLink} inline-flex items-center gap-1`}
          >
            Account
            <Chevron open={open === "account"} />
          </button>
          {open === "account" && (
            <div
              id="account-menu"
              className="hud absolute top-full right-0 z-50 mt-3 w-48 p-2 text-sm text-slate-200 [background:#070c14]"
            >
              {ACCOUNT.map((item) => (
                <Link key={item.href} href={item.href} onClick={close} className={menuItem}>
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  close();
                  void signOut(getFirebase().auth);
                }}
                className={`${menuItem} w-full text-left text-slate-400`}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      )}

      <span className="hidden border border-slate-700 px-2 py-0.5 font-mono text-xs text-slate-400 xl:inline">
        V0.6
      </span>

      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={open === "phone"}
          aria-controls="phone-menu"
          onClick={() => toggle("phone")}
          className={`${navLink} inline-flex items-center gap-2`}
        >
          <MenuIcon open={open === "phone"} />
          Menu
        </button>
        {open === "phone" && (
          <nav
            id="phone-menu"
            aria-label="Main"
            className="hud absolute inset-x-0 top-full z-50 mt-3 p-3 [background:#070c14]"
          >
            <p className="hud-title px-3 pb-1 text-xs">Arsenal</p>
            <div className="grid grid-cols-2 gap-1">
              {ARSENAL.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className={`${menuItem} font-display text-base font-semibold tracking-[0.08em] text-slate-100 uppercase`}
                >
                  {item.label}
                </Link>
              ))}
              <DiscordLink
                onClick={close}
                className={`${menuItem} font-display text-base font-semibold tracking-[0.08em] text-cyan-300 uppercase`}
              >
                Discord
              </DiscordLink>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 border-t border-slate-800 pt-2">
              {MAIN.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className={`${menuItem} font-display text-base font-semibold tracking-[0.08em] text-cyan-300 uppercase`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
      {open ? (
        <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" />
      ) : (
        <path d="M2 4h12M2 8h8M2 12h12" stroke="currentColor" strokeWidth="1.5" />
      )}
    </svg>
  );
}
