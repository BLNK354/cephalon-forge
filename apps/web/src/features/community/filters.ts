import {
  BUILD_CONTENT,
  BUILD_GOALS,
  type BuildContent,
  type BuildGoal,
} from "@cephalon-forge/shared";

/** Forma choices. Firestore matches each count separately, so keep the ranges short. */
export const FORMA_LIMITS = [0, 2, 4] as const;

/** What the Community page is showing. The page address holds the same values. */
export interface CommunityFilters {
  q: string;
  /** Warframe family, so "saryn" covers Saryn Prime too. */
  warframe: string;
  goal: BuildGoal | "";
  content: BuildContent | "";
  /** At most this many Forma. */
  forma: number | null;
  /** Only builds made with the current game data. */
  current: boolean;
  /** Only builds picked by moderators. */
  picked: boolean;
  /** Most liked first, instead of last updated. */
  popular: boolean;
}

type Params = Record<string, string | string[] | undefined>;

/** Reads filters from the address. Anything unknown is ignored. */
export function readFilters(params: Params, families: ReadonlySet<string>): CommunityFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const forma = one("forma");
  return {
    q: one("q").trim().slice(0, 80),
    warframe: families.has(one("warframe")) ? one("warframe") : "",
    goal: Object.hasOwn(BUILD_GOALS, one("goal")) ? (one("goal") as BuildGoal) : "",
    content: Object.hasOwn(BUILD_CONTENT, one("content")) ? (one("content") as BuildContent) : "",
    forma: FORMA_LIMITS.find((n) => String(n) === forma) ?? null,
    current: one("current") === "1",
    picked: one("picked") === "1",
    popular: one("sort") === "popular",
  };
}

/** The address for these filters, leaving out the ones that aren't set. */
export function communityHref(f: CommunityFilters, after?: string): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.warframe) p.set("warframe", f.warframe);
  if (f.goal) p.set("goal", f.goal);
  if (f.content) p.set("content", f.content);
  if (f.forma !== null) p.set("forma", String(f.forma));
  if (f.current) p.set("current", "1");
  if (f.picked) p.set("picked", "1");
  if (f.popular) p.set("sort", "popular");
  if (after) p.set("after", after);
  const query = p.toString();
  return query ? `/community?${query}` : "/community";
}
