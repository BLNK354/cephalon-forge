import type { User } from "firebase/auth";
import type { BuildRequestReply, ReadRequest } from "@/lib/buildRequest/handle";

/* The browser's side of typed requests. The reply is settings for the build maker. */

export type { ReadRequest };

/** True when a read request is for a weapon build (its mods are weapon mods). */
export const isWeaponRequest = (r: ReadRequest) =>
  Boolean(r.weapon || r.unknownWeapon || r.weaponGoal);

/** The builder page for what a request names, if it names something. */
export function builderPathFor(request: ReadRequest): string | null {
  if (request.weapon) return `/builder/weapon/${request.weapon.id}`;
  if (request.warframe && !isWeaponRequest(request)) return `/builder/${request.warframe.id}`;
  return null;
}

/** Mod ids of every Primed mod in a list, for requests that leave them out. */
export function primedIds(mods: Iterable<{ id: string; name: string }>): string[] {
  return [...mods].filter((m) => m.name.startsWith("Primed ")).map((m) => m.id);
}

export class RequestError extends Error {}

export async function readBuildRequest(
  user: User,
  text: string,
  /** The builder it was typed in, if any. */
  page?: "warframe" | "weapon",
): Promise<{ request: ReadRequest; left: number } | { offTopic: true; left: number }> {
  let res: Response;
  try {
    res = await fetch("/api/build-request", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await user.getIdToken()}`,
      },
      body: JSON.stringify({ text, page }),
    });
  } catch {
    throw new RequestError("Couldn't reach the site. Check your connection and try again.");
  }
  const reply = (await res.json().catch(() => ({}))) as BuildRequestReply;
  if ("error" in reply || !res.ok) {
    throw new RequestError(
      ("error" in reply && reply.error) || "Something went wrong. Please try again.",
    );
  }
  return reply;
}

/** A request read on one page, waiting for the builder of the Warframe or weapon it names. */
const HANDOFF = "cephalon-forge:build-request";

export function handOff(request: ReadRequest, text: string) {
  sessionStorage.setItem(HANDOFF, JSON.stringify({ request, text }));
}

/** The request handed off for this Warframe or weapon, if any. Read during the first render. */
export function peekHandOff(id: string): { request: ReadRequest; text: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(HANDOFF);
    if (!raw) return null;
    const value = JSON.parse(raw) as { request: ReadRequest; text: string };
    const target = value.request.weapon?.id ?? value.request.warframe?.id;
    return target === id ? value : null;
  } catch {
    return null;
  }
}

export function clearHandOff() {
  sessionStorage.removeItem(HANDOFF);
}
