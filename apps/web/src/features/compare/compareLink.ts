/*
 * Which two builds /compare shows is in its address: `?a=` and `?b=`. A shared build is its
 * id; one of your own saved builds is `my.` and its id, because a build's private and
 * shared copies have the same id and can differ.
 */

const MINE = "my.";

export const myBuildRef = (id: string) => MINE + id;

export function parseRef(ref: string | null): { id: string; mine: boolean } | null {
  const mine = ref?.startsWith(MINE) ?? false;
  const id = mine ? ref!.slice(MINE.length) : ref;
  return id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? { id, mine } : null;
}

export function compareHref(a: string | null, b: string | null): string {
  const params = new URLSearchParams();
  if (a) params.set("a", a);
  if (b) params.set("b", b);
  return `/compare?${params}`;
}

/** Finds the build in a pasted link to a shared page. A bare id works too. */
export function refFromLink(input: string): string | null {
  const text = input.trim();
  const id = /\/community\/([^/?#\s]+)/.exec(text)?.[1] ?? text;
  const parsed = parseRef(id);
  return parsed && !parsed.mine ? parsed.id : null;
}
