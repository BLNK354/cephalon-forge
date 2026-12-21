import { cache } from "react";
import { doc, getDoc, Timestamp } from "firebase/firestore/lite";
import { PublishedLoadoutSchema, type PublishedLoadout } from "@cephalon-forge/shared";
import { getPublicFirestore } from "@/lib/firebase/server";

/** A shared loadout and its author's public name, read as a signed-out visitor. */
export interface SharedLoadout {
  loadout: PublishedLoadout;
  authorName: string | null;
}

/** Null when it doesn't exist or isn't shared any more. */
export const getSharedLoadout = cache(async (loadoutId: string): Promise<SharedLoadout | null> => {
  const db = getPublicFirestore();
  const [main, more] = await Promise.all([
    getDoc(doc(db, "publishedLoadouts", loadoutId)),
    getDoc(doc(db, "publishedLoadouts", loadoutId, "more", "pieces")),
  ]);
  const data = main.data();
  if (!data) return null;
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  // The heavy weapon and Archwing pieces live in their own document (see services/loadouts.ts).
  const morePieces = (more.data()?.pieces as Record<string, unknown> | undefined) ?? {};
  const parsed = PublishedLoadoutSchema.safeParse({
    ...data,
    pieces: { ...(data.pieces as Record<string, unknown>), ...morePieces },
    createdAt: millis(data.createdAt),
    updatedAt: millis(data.updatedAt),
  });
  if (!parsed.success) return null;
  const profile = (await getDoc(doc(db, "profiles", parsed.data.authorId))).data();
  return {
    loadout: parsed.data,
    authorName: (profile?.displayName as string | undefined) ?? null,
  };
});
