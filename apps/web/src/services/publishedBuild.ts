import { cache } from "react";
import { doc, getDoc, Timestamp } from "firebase/firestore/lite";
import { PublishedBuildSchema, type PublishedBuild } from "@cephalon-forge/shared";
import { getPublicFirestore } from "@/lib/firebase/server";

export interface SharedBuild {
  build: PublishedBuild;
  authorName: string;
}

/**
 * A published build and its author's current name, for server components.
 * Null when it doesn't exist (or doesn't match the schema). One read per
 * request, however many components ask.
 */
export const getSharedBuild = cache(async (buildId: string): Promise<SharedBuild | null> => {
  const db = getPublicFirestore();
  const data = (await getDoc(doc(db, "published", buildId))).data();
  if (!data) return null;
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  const parsed = PublishedBuildSchema.safeParse({
    ...data,
    createdAt: millis(data.createdAt),
    updatedAt: millis(data.updatedAt),
  });
  if (!parsed.success) return null;
  const profile = await getDoc(doc(db, "profiles", parsed.data.authorId));
  return {
    build: parsed.data,
    authorName: (profile.data()?.displayName as string | undefined) ?? "Unknown player",
  };
});
