import type { Metadata } from "next";
import { MakeLoadout } from "@/features/loadouts/MakeLoadout";
import { makerItems } from "@/features/loadouts/makerItems";

export const metadata: Metadata = { title: "Make a loadout", robots: { index: false } };

export default function MakeLoadoutPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">Make a loadout</h1>
      <p className="mt-2 max-w-prose text-sm text-slate-400">
        Pick a goal and the Warframe, weapons and companion you want. Each piece gets its own build
        for that goal, with why. Check them, then save them all as a loadout.
      </p>
      <div className="mt-8">
        <MakeLoadout items={makerItems()} />
      </div>
    </div>
  );
}
