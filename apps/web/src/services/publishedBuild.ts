import { cache } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type DocumentData,
  type QueryConstraint,
} from "firebase/firestore/lite";
import { manifest, warframes } from "@cephalon-forge/game-data";
import { PublishedBuildSchema, searchWords, type PublishedBuild } from "@cephalon-forge/shared";
import type { CommunityFilters } from "@/features/community/filters";
import { getPublicFirestore } from "@/lib/firebase/server";

/*
 * Shared builds for server components, read as a signed-out visitor.
 * Every document read counts towards the free daily limit, so lists come a page
 * at a time and nothing is read twice in one request.
 */

export interface SharedBuild {
  build: PublishedBuild;
  authorName: string | null;
}

export interface SharedBuildPage {
  builds: SharedBuild[];
  /** Where the next page starts, or null on the last one. */
  next: string | null;
}

const PAGE_SIZE = 24;

function toBuild(data: DocumentData | undefined): PublishedBuild | null {
  if (!data) return null;
  const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : v);
  const parsed = PublishedBuildSchema.safeParse({
    ...data,
    createdAt: millis(data.createdAt),
    updatedAt: millis(data.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}

const getAuthorName = cache(async (uid: string): Promise<string | null> => {
  const data = (await getDoc(doc(getPublicFirestore(), "profiles", uid))).data();
  return (data?.displayName as string | undefined) ?? null;
});

const withAuthor = async (build: PublishedBuild): Promise<SharedBuild> => ({
  build,
  authorName: await getAuthorName(build.authorId),
});

/** One shared build, public or unlisted. Null when it doesn't exist or isn't readable. */
export const getSharedBuild = cache(async (buildId: string): Promise<SharedBuild | null> => {
  const build = toBuild((await getDoc(doc(getPublicFirestore(), "published", buildId))).data());
  return build && withAuthor(build);
});

/** A page's starting point in the address: the last build's likes (if sorted by them) and time. */
function encodeCursor(data: DocumentData, popular: boolean): string | null {
  const t: unknown = data.updatedAt;
  if (!(t instanceof Timestamp)) return null;
  return `${popular ? `${data.likeCount}-` : ""}${t.seconds}-${t.nanoseconds}`;
}

function decodeCursor(cursor: string | undefined, popular: boolean): unknown[] | null {
  const m = /^(?:(\d{1,9})-)?(\d{9,11})-(\d{1,9})$/.exec(cursor ?? "");
  if (!m || popular !== (m[1] !== undefined)) return null;
  const time = new Timestamp(Number(m[2]), Number(m[3]));
  return popular ? [Number(m[1]), time] : [time];
}

async function listPublic(
  filters: QueryConstraint[],
  after: string | undefined,
  popular = false,
  keep: (build: PublishedBuild) => boolean = () => true,
): Promise<SharedBuildPage> {
  const start = decodeCursor(after, popular);
  const snap = await getDocs(
    query(
      collection(getPublicFirestore(), "published"),
      where("visibility", "==", "public"),
      ...filters,
      ...(popular ? [orderBy("likeCount", "desc")] : []),
      orderBy("updatedAt", "desc"),
      ...(start ? [startAfter(...start)] : []),
      // One extra tells whether there's another page.
      limit(PAGE_SIZE + 1),
    ),
  );
  const docs = snap.docs.slice(0, PAGE_SIZE);
  const builds = docs.flatMap((d) => {
    const build = toBuild(d.data());
    return build && keep(build) ? [build] : [];
  });
  const last = docs.at(-1);
  return {
    builds: await Promise.all(builds.map(withAuthor)),
    next: snap.docs.length > PAGE_SIZE && last ? encodeCursor(last.data(), popular) : null,
  };
}

/** Public builds, last updated or most liked first. */
export function listCommunityBuilds(f: CommunityFilters, after?: string): Promise<SharedBuildPage> {
  const filters: QueryConstraint[] = [];
  if (f.warframe) {
    const ids = warframes.filter((w) => w.familyId === f.warframe).map((w) => w.id);
    filters.push(where("warframeId", "in", ids));
  } else if (f.kind) {
    // Builds shared before weapons get `kind` from the daily job (lib/communityStats/job.ts).
    filters.push(where("kind", "==", f.kind));
  }
  if (f.goal) filters.push(where("goal", "==", f.goal));
  if (f.content) filters.push(where("content", "==", f.content));
  if (f.forma !== null) {
    const counts = Array.from({ length: f.forma + 1 }, (_, n) => n);
    filters.push(where("formaCount", "in", counts));
  }
  if (f.current) filters.push(where("gameDataVersion", "==", manifest.version));

  if (f.picked) filters.push(where("picked", "==", true));

  // Firestore can look for one word. It gets the longest; the rest are checked here.
  const words = searchWords(f.q).sort((a, b) => b.length - a.length);
  if (words[0]) filters.push(where("terms", "array-contains", words[0]));
  return listPublic(filters, after, f.popular, (b) => words.every((w) => b.terms?.includes(w)));
}

export interface Player {
  uid: string;
  displayName: string;
}

export const getPlayer = cache(async (name: string): Promise<Player | null> => {
  if (!/^[A-Za-z0-9._-]{3,24}$/.test(name)) return null;
  const holder = await getDoc(doc(getPublicFirestore(), "usernames", name.toLowerCase()));
  const uid = holder.data()?.uid as string | undefined;
  const displayName = uid && (await getAuthorName(uid));
  return uid && displayName ? { uid, displayName } : null;
});

export function listPlayerBuilds(uid: string, after?: string): Promise<SharedBuildPage> {
  return listPublic([where("authorId", "==", uid)], after);
}
