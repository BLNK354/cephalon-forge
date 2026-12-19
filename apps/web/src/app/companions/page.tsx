import type { Metadata } from "next";
import Link from "next/link";
import { companions } from "@cephalon-forge/game-data";
import type { Companion } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { DataSourceNote } from "@/components/shared/DataSourceNote";

export const metadata: Metadata = {
  title: "Companions",
  description: "Pick a sentinel, MOA, Hound or beast companion to build.",
};

const GROUPS = [
  { id: "sentinels", title: "Sentinels", match: (c: Companion) => c.type === "Sentinel" },
  { id: "moas", title: "MOAs", match: (c: Companion) => c.modular === "moa" },
  { id: "hounds", title: "Hounds", match: (c: Companion) => c.modular === "hound" },
  { id: "beasts", title: "Beasts", match: (c: Companion) => c.class === "beast" },
];

export default function CompanionsPage() {
  return (
    <div className="arsenal mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50 uppercase">
        Companions
      </h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Sentinels, MOAs, Hounds, Kubrows, Kavats, Vulpaphylas, Predasites and the Helminth Charger.
        Pick one to build it. A MOA or Hound is listed by its Model; you pick its other parts in the
        builder.
      </p>
      {GROUPS.map((g) => {
        const list = companions.filter(g.match);
        return (
          <section key={g.id} aria-labelledby={`${g.id}-heading`} className="mt-8">
            <h2
              id={`${g.id}-heading`}
              className="font-display text-2xl font-semibold tracking-wide text-slate-100 uppercase"
            >
              {g.title}{" "}
              <span className="text-base font-normal text-slate-500">({list.length})</span>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
              {list.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/builder/companion/${c.id}`}
                    className="hud block h-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                  >
                    <span aria-hidden className="flex h-28 items-center justify-center p-3">
                      <GameArt
                        folder="companions"
                        id={c.id}
                        className="max-h-full max-w-full object-contain"
                        fallback={
                          <span className="font-display text-4xl text-cyan-300/60">
                            {c.name.slice(0, 2).toUpperCase()}
                          </span>
                        }
                      />
                    </span>
                    <span className="block border-t border-slate-700/50 px-3 py-2">
                      <span className="block truncate font-display text-lg leading-tight font-semibold text-slate-100">
                        {c.name}
                      </span>
                      <span className="block truncate text-xs text-slate-400">{c.type}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
