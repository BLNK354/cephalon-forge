import Link from "next/link";
import { PRODUCT_NAME, SCHEMA_VERSION } from "@cephalon-forge/shared";
import { CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { FrameScene } from "@/components/game/FrameScene";
import { GameArt } from "@/components/game/GameArt";
import { WelcomeDialog } from "@/components/home/WelcomeDialog";
import { BackendStatus } from "@/components/shared/BackendStatus";
import { ARSENAL } from "@/lib/arsenal";

export default function HomePage() {
  return (
    <div className="arsenal mx-auto max-w-6xl px-6 py-12">
      <WelcomeDialog />
      <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_24rem]">
        <div>
          <p className="eyebrow">Goal-driven Warframe builds</p>
          <h1 className="mt-4 font-display text-6xl leading-none font-semibold tracking-[0.08em] text-slate-50 uppercase">
            {PRODUCT_NAME}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-slate-300">
            A build lab that does the maths deterministically, tells you what it can and can&apos;t
            calculate yet, and explains why a build works.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/builder" className="btn-primary">
              Enter the Arsenal
            </Link>
            <Link href="/community" className="btn-secondary">
              Community builds
            </Link>
          </div>
        </div>
        <FrameScene id="excalibur-umbra" name="Excalibur Umbra" className="h-96" />
      </div>

      <section aria-labelledby="arsenal-heading" className="mt-14">
        <div className="flex items-center gap-4">
          <h2 id="arsenal-heading" className="hud-title">
            Arsenal
          </h2>
          <span
            aria-hidden="true"
            className="h-px flex-1 bg-gradient-to-r from-slate-700 to-transparent"
          />
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ARSENAL.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="hud group flex h-full flex-col items-center p-3 text-center transition-colors hover:border-cyan-300/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                <GameArt
                  folder={item.art.folder}
                  id={item.art.id}
                  className="h-24 w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  fallback={<span className="h-24" aria-hidden="true" />}
                />
                <span className="mt-2 font-display text-lg font-semibold tracking-[0.1em] text-slate-100 uppercase group-hover:text-cyan-300">
                  {item.label}
                </span>
                <span className="text-xs text-slate-400">{item.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="news-heading" className="hud mt-10 p-5">
        <h2 id="news-heading" className="hud-title">
          New in V0.6
        </h2>
        <p className="mt-2 text-sm text-slate-300">
          Every piece of your equipment now has a builder: weapons with Rivens, companions,
          Archwings and Necramechs, Kitguns and Zaws, K-Drives, Amps and the Railjack. Put your
          builds together as a loadout, have one made for a goal, and share it with a link.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/loadouts" className="btn-secondary">
            Make a loadout
          </Link>
        </div>
      </section>

      <div className="mt-12 space-y-1 font-mono text-xs text-slate-500">
        <p>
          schema v{SCHEMA_VERSION} · calculation v{CALCULATION_VERSION}
        </p>
        <BackendStatus />
      </div>
    </div>
  );
}
