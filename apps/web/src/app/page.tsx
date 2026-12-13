import Link from "next/link";
import { PRODUCT_NAME, SCHEMA_VERSION } from "@cephalon-forge/shared";
import { CALCULATION_VERSION } from "@cephalon-forge/build-engine";
import { FrameScene } from "@/components/game/FrameScene";
import { BackendStatus } from "@/components/shared/BackendStatus";

const roadmap = [
  { label: "Warframe catalog ✓", detail: "Browse frames, variants, base stats and abilities." },
  { label: "Build editor ✓", detail: "Mods, ranks, Aura and Exilus, polarities and Forma." },
  { label: "Honest calculations ✓", detail: "Capacity and supported stats, with gaps flagged." },
  { label: "Private builds ✓", detail: "Sign in with Google or email and keep your builds." },
  {
    label: "Shared builds ✓",
    detail: "Publish a build, or find, like and copy other players' builds.",
  },
  { label: "Coming next", detail: "Comments on shared builds." },
];

export default function HomePage() {
  return (
    <div className="arsenal mx-auto max-w-6xl px-6 py-12">
      <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_24rem]">
        <div>
          <p className="font-mono text-xs tracking-[0.3em] text-cyan-400 uppercase">
            Goal-driven Warframe builds
          </p>
          <h1 className="mt-4 font-display text-6xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
            {PRODUCT_NAME}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-slate-300">
            A build lab that does the maths deterministically, tells you what it can and can&apos;t
            calculate yet, and explains why a build works.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/builder"
              className="inline-flex min-h-11 items-center rounded-md bg-cyan-400 px-5 font-medium text-slate-950 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              Enter the Arsenal
            </Link>
            <Link
              href="/community"
              className="inline-flex min-h-11 items-center rounded-md border border-slate-600 px-5 text-slate-100 hover:border-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              Community builds
            </Link>
          </div>
        </div>
        <FrameScene id="excalibur-umbra" name="Excalibur Umbra" className="h-96" />
      </div>

      <section aria-labelledby="roadmap-heading" className="mt-12">
        <h2 id="roadmap-heading" className="text-sm font-semibold text-slate-200">
          Where things stand
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {roadmap.map((item) => (
            <li key={item.label} className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <p className="font-medium text-slate-100">{item.label}</p>
              <p className="mt-1 text-sm text-slate-400">{item.detail}</p>
            </li>
          ))}
        </ul>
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
