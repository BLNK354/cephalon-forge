import type { Metadata } from "next";
import { weapons } from "@cephalon-forge/game-data";
import { DataSourceNote } from "@/components/shared/DataSourceNote";
import { WeaponCatalog, type WeaponSummary } from "@/components/weapons/WeaponCatalog";

export const metadata: Metadata = {
  title: "Weapons",
  description:
    "Browse every primary, secondary, melee and companion weapon with its stats and polarities.",
};

export default function WeaponsPage() {
  // Send only what the list needs to the browser, not the full catalog.
  const summaries: WeaponSummary[] = weapons.map((w) => ({
    id: w.id,
    name: w.name,
    slot: w.slot,
    className: w.className,
    companion: Boolean(w.companion),
  }));

  return (
    <div className="arsenal mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl font-semibold tracking-wide text-slate-50 uppercase">
        Weapons
      </h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Every primary, secondary and melee weapon in the current data release, the weapons of
        companions (sentinels, MOAs, Hounds and beasts), and arch-guns and arch-melee. Pick one to
        see its stats, attacks, polarities and the mods made for it. Kitguns and Zaws come later.
      </p>
      <div className="mt-8">
        <WeaponCatalog weapons={summaries} />
      </div>
      <div className="mt-10">
        <DataSourceNote />
      </div>
    </div>
  );
}
