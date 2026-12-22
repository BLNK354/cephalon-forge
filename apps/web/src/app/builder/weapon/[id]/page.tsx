import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isWeaponModPickable, playerMods, weaponSlotLayout } from "@cephalon-forge/build-engine";
import {
  getArcanesForWeapon,
  getModsForWeapon,
  getPartsForWeapon,
  getWeapon,
  manifest,
  weapons,
} from "@cephalon-forge/game-data";
import type { Weapon, WeaponMod } from "@cephalon-forge/shared";
import { WeaponEditor } from "@/components/weapon-builder/WeaponEditor";

/** Weapons the builder opens: primary, secondary and melee. */
function buildable(weapon: Weapon | undefined): weapon is Weapon {
  return Boolean(weapon);
}

export function generateStaticParams() {
  return weapons.filter((w) => buildable(w)).map((w) => ({ id: w.id }));
}

export async function generateMetadata(
  props: PageProps<"/builder/weapon/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const weapon = getWeapon(id);
  return { title: buildable(weapon) ? `${weapon.name} build` : "Weapon builder" };
}

/** Mods this weapon can use in some slot, one entry per in-game mod. */
function modsFor(weapon: Weapon): WeaponMod[] {
  const kinds = [...new Set(weaponSlotLayout(weapon).map((s) => s.kind))];
  const fits = getModsForWeapon(weapon).filter((m) =>
    kinds.some((kind) => isWeaponModPickable(m, kind, weapon)),
  );
  return playerMods(fits);
}

export default function WeaponBuilderPage(props: PageProps<"/builder/weapon/[id]">) {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-6xl px-6 py-10 text-slate-400">Loading builder…</div>}
    >
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const weapon = getWeapon(id);
  if (!buildable(weapon)) notFound();
  return (
    <WeaponEditor
      weapon={weapon}
      mods={modsFor(weapon)}
      arcanes={getArcanesForWeapon(weapon)}
      parts={getPartsForWeapon(weapon)}
      gameDataVersion={manifest.version}
    />
  );
}
