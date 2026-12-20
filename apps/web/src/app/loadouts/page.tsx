import type { Metadata } from "next";
import { MyLoadouts } from "@/features/loadouts/MyLoadouts";

export const metadata: Metadata = {
  title: "My loadouts",
  description: "Your Warframe, weapon and companion builds, put together.",
  robots: { index: false },
};

export default function MyLoadoutsPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">My loadouts</h1>
      <p className="mt-2 max-w-prose text-sm text-slate-400">
        A loadout puts your saved builds together: a Warframe, its weapons and a companion with its
        weapon. Private to your account, unless you share one.
      </p>
      <div className="mt-8">
        <MyLoadouts />
      </div>
    </div>
  );
}
