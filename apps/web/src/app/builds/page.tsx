import type { Metadata } from "next";
import Link from "next/link";
import {
  ampParts,
  archwings,
  companions,
  kdrives,
  manifest,
  necramechs,
  warframes,
  weapons,
} from "@cephalon-forge/game-data";
import { ampName } from "@/features/operator/ampName";
import { MyBuildsList } from "@/features/saved-builds/MyBuildsList";

export const metadata: Metadata = {
  title: "My builds",
  description: "Your saved private builds.",
};

export default function MyBuildsPage() {
  const warframeNames = Object.fromEntries(warframes.map((w) => [w.id, w.name]));
  const weaponNames = Object.fromEntries(weapons.map((w) => [w.id, w.name]));
  const companionNames = Object.fromEntries(companions.map((c) => [c.id, c.name]));
  const archwingNames = Object.fromEntries(archwings.map((a) => [a.id, a.name]));
  const necramechNames = Object.fromEntries(necramechs.map((n) => [n.id, n.name]));
  const kdriveNames = Object.fromEntries(kdrives.map((k) => [k.id, k.name]));
  const ampNames = Object.fromEntries(
    ampParts.filter((p) => p.part === "prism").map((p) => [p.id, ampName(p.name)]),
  );
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-50">My builds</h1>
          <p className="mt-2 text-sm text-slate-400">
            Private to your account, unless you share one.
          </p>
        </div>
        <Link
          href="/builder"
          className="inline-flex min-h-10 items-center rounded-md bg-cyan-400 px-4 text-sm font-medium text-slate-950 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          New build
        </Link>
      </div>
      <div className="mt-8">
        <MyBuildsList
          warframeNames={warframeNames}
          weaponNames={weaponNames}
          companionNames={companionNames}
          archwingNames={archwingNames}
          necramechNames={necramechNames}
          kdriveNames={kdriveNames}
          ampNames={ampNames}
          currentDataVersion={manifest.version}
        />
      </div>
    </div>
  );
}
