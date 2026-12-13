import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isPickable } from "@cephalon-forge/build-engine";
import { arcanes, getWarframe, manifest, mods, shards, warframes } from "@cephalon-forge/game-data";
import type { Mod, Warframe } from "@cephalon-forge/shared";
import { BuildEditor } from "@/components/builder/BuildEditor";

export function generateStaticParams() {
  return warframes.map((w) => ({ id: w.id }));
}

export async function generateMetadata(props: PageProps<"/builder/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const warframe = getWarframe(id);
  return { title: warframe ? `${warframe.name} build` : "Builder" };
}

/**
 * Mods this Warframe can use in any slot. Same-named copies from non-standard
 * source paths (e.g. a second "Intensify" with a different max rank) are left
 * out so the picker shows one entry per in-game mod.
 */
function modsFor(warframe: Warframe): Mod[] {
  const fits = mods.filter((m) =>
    (["aura", "exilus", "normal"] as const).some((kind) => isPickable(m, kind, warframe)),
  );
  const standardNames = new Set(
    fits.filter((m) => m.sourceVariant === "standard").map((m) => m.name),
  );
  return fits.filter((m) => m.sourceVariant === "standard" || !standardNames.has(m.name));
}

export default function BuilderPage(props: PageProps<"/builder/[id]">) {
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
  const warframe = getWarframe(id);
  if (!warframe) notFound();
  return (
    <BuildEditor
      warframe={warframe}
      mods={modsFor(warframe)}
      arcanes={arcanes}
      shards={shards}
      gameDataVersion={manifest.version}
    />
  );
}
