import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadoutEditor } from "@/features/loadouts/LoadoutEditor";
import { loadoutItemNames } from "@/features/loadouts/itemNames";

export const metadata: Metadata = { title: "Loadout", robots: { index: false } };

export default function LoadoutPage(props: PageProps<"/loadouts/[id]">) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Suspense fallback={<p className="text-slate-400">Loading…</p>}>
        <Editor params={props.params} />
      </Suspense>
    </div>
  );
}

/** Loadouts are private, so nothing here is rendered ahead: the id comes with the visit. */
async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LoadoutEditor loadoutId={id} names={loadoutItemNames()} />;
}
