import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { companionSlotProblem, playerMods } from "@cephalon-forge/build-engine";
import {
  companions,
  getCompanion,
  getModsForCompanion,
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

/** A beast's own claws; for a sentinel, every robotic weapon it can carry. */
function weaponsFor(companion: Companion): CompanionWeaponLink[] {
  if (companion.weaponId) {
    const claws = getWeapon(companion.weaponId);
    return claws ? [{ id: claws.id, name: claws.name }] : [];
  }
  return weapons.filter((w) => w.companion === "robotic").map((w) => ({ id: w.id, name: w.name }));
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
      weapons={weaponsFor(companion)}
      gameDataVersion={manifest.version}
    />
  );
}
