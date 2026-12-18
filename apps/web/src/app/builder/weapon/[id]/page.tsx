import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isWeaponModPickable, weaponSlotLayout } from "@cephalon-forge/build-engine";
import {
  getArcanesForWeapon,
  getModsForWeapon,
  getWeapon,
  manifest,
  weapons,
} from "@cephalon-forge/game-data";
import type { Weapon, WeaponMod } from "@cephalon-forge/shared";
import { WeaponEditor } from "@/components/weapon-builder/WeaponEditor";

/** Weapons the builder opens. Melee joins with stances and combos in the next step. */
function buildable(weapon: Weapon | undefined): weapon is Weapon {
  return Boolean(weapon && weapon.slot !== "melee");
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

/**
 * Mods this weapon can use in some slot. Same-named copies from other source paths (Flawed
 * and Conclave copies are already left out by the slot check) show once.
 */
function modsFor(weapon: Weapon): WeaponMod[] {
  const kinds = [...new Set(weaponSlotLayout(weapon).map((s) => s.kind))];
  const fits = getModsForWeapon(weapon).filter((m) =>
    kinds.some((kind) => isWeaponModPickable(m, kind, weapon)),
  );
  const standardNames = new Set(
    fits.filter((m) => m.sourceVariant === "standard").map((m) => m.name),
  );
  return fits.filter((m) => m.sourceVariant === "standard" || !standardNames.has(m.name));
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
      gameDataVersion={manifest.version}
    />
  );
}
