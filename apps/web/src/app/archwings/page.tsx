import type { Metadata } from "next";
import Link from "next/link";
import { archwings, kdrives, necramechs, weapons } from "@cephalon-forge/game-data";
import type { ArtFolder } from "@/lib/gameArt";
import { GameArt } from "@/components/game/GameArt";
import { DataSourceNote } from "@/components/shared/DataSourceNote";

export const metadata: Metadata = {
  title: "Archwings, Necramechs and K-Drives",
  description: "Pick an Archwing, Necramech, arch-gun, arch-melee or K-Drive to build.",
};

const GROUPS: {
  id: string;
  title: string;
  folder: ArtFolder;
  items: { id: string; name: string; note: string; href: string }[];
}[] = [
  {
    id: "archwings",
    title: "Archwings",
    folder: "archwings",
    items: archwings.map((a) => ({
      id: a.id,
      name: a.name,
      note: a.abilities.map((ab) => ab.name).join(", "),
      href: `/builder/archwing/${a.id}`,
    })),
  },
  {
    id: "necramechs",
    title: "Necramechs",
    folder: "necramechs",
    items: necramechs.map((n) => ({
      id: n.id,
      name: n.name,
      note: n.abilities.map((ab) => ab.name).join(", "),
      href: `/builder/necramech/${n.id}`,
    })),
  },
  {
    id: "arch-guns",
    title: "Arch-guns",
    folder: "weapons",
    items: weapons
      .filter((w) => w.slot === "arch-gun")
      .map((w) => ({
        id: w.id,
        name: w.name,
        note: `${w.atmosphere?.className ?? "Arch-gun"} as a heavy weapon`,
        href: `/builder/weapon/${w.id}`,
      })),
  },
  {
    id: "arch-melee",
    title: "Arch-melee",
    folder: "weapons",
    items: weapons
      .filter((w) => w.slot === "arch-melee")
      .map((w) => ({
        id: w.id,
        name: w.name,
        note: "Arch-melee",
        href: `/builder/weapon/${w.id}`,
      })),
  },
  {
    id: "k-drives",
    title: "K-Drives",
    folder: "kdrives",
    items: kdrives.map((k) => ({
      id: k.id,
      name: k.name,
      note: "K-Drive board",
      href: `/builder/k-drive/${k.id}`,
    })),
  },
];

export default function ArchwingsPage() {
  return (
    <div className="arsenal mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50 uppercase">
        Archwings, Necramechs and K-Drives
      </h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Archwings fly in space and Archwing missions, each with one arch-gun and one arch-melee. An
        arch-gun is also the heavy weapon you call down in normal missions, where it has its own
        stats. Necramechs walk in open worlds and fire an arch-gun with those heavy weapon stats.
        K-Drives are hoverboards for open worlds; the board names one, and its other parts only
        change its look. Pick one to build it.
      </p>
      {GROUPS.map((g) => (
        <section
          key={g.id}
          id={g.id}
          aria-labelledby={`${g.id}-heading`}
          className="mt-8 scroll-mt-20"
        >
          <h2
            id={`${g.id}-heading`}
            className="font-display text-2xl font-semibold tracking-wide text-slate-100 uppercase"
          >
            {g.title}{" "}
            <span className="text-base font-normal text-slate-500">({g.items.length})</span>
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {g.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="hud block h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                >
                  <span aria-hidden className="flex h-28 items-center justify-center p-3">
                    <GameArt
                      folder={g.folder}
                      id={item.id}
                      className="max-h-full max-w-full object-contain"
                      fallback={
                        <span className="font-display text-4xl text-cyan-300/60">
                          {item.name.slice(0, 2).toUpperCase()}
                        </span>
                      }
                    />
                  </span>
                  <span className="block border-t border-slate-700/50 px-3 py-2">
                    <span className="block truncate font-display text-lg leading-tight font-semibold text-slate-100">
                      {item.name}
                    </span>
                    <span className="block truncate text-xs text-slate-400">{item.note}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
