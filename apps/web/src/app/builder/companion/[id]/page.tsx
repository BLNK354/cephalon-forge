import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { companionSlotProblem, playerMods } from "@cephalon-forge/build-engine";
import {
  companions,
  getCompanion,
  getModsForCompanion,
  getPartsForCompanion,
  getWeapon,
  manifest,
  weapons,
} from "@cephalon-forge/game-data";
import type { Companion } from "@cephalon-forge/shared";
import {
  CompanionEditor,
  type CompanionWeaponLink,
} from "@/components/companion-builder/CompanionEditor";

export function generateStaticParams() {
  return companions.map((c) => ({ id: c.id }));
}

export async function generateMetadata(
  props: PageProps<"/builder/companion/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const companion = getCompanion(id);
  return { title: companion ? `${companion.name} build` : "Companion builder" };
}

const isHoundWeapon = (w: { compatibilityTags: string[] }) =>
  w.compatibilityTags.includes("HOUND_WEAPON");

/**
 * A beast's own claws; for a Hound, every Hound weapon (its Model's first); for a sentinel
 * or MOA, every other robotic weapon.
 */
function weaponsFor(companion: Companion): CompanionWeaponLink[] {
  const link = (w: { id: string; name: string }) => ({ id: w.id, name: w.name });
  if (companion.class === "beast") {
    const claws = companion.weaponId ? getWeapon(companion.weaponId) : undefined;
    return claws ? [link(claws)] : [];
  }
  const robotic = weapons.filter((w) => w.companion === "robotic");
  if (companion.modular === "hound") {
    return robotic
      .filter(isHoundWeapon)
      .sort((a, b) => Number(b.id === companion.weaponId) - Number(a.id === companion.weaponId))
      .map(link);
  }
  return robotic.filter((w) => !isHoundWeapon(w)).map(link);
}

export default function CompanionBuilderPage(props: PageProps<"/builder/companion/[id]">) {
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
  const companion = getCompanion(id);
  if (!companion) notFound();
  const mods = playerMods(getModsForCompanion(companion)).filter(
    (m) => companionSlotProblem(m, companion) === null,
  );
  return (
    <CompanionEditor
      companion={companion}
      mods={mods}
      parts={getPartsForCompanion(companion)}
      weapons={weaponsFor(companion)}
      gameDataVersion={manifest.version}
    />
  );
}
