import type { User } from "firebase/auth";
import type { BuildRequestReply, ReadRequest } from "@/lib/buildRequest/handle";

/* The browser's side of typed requests. The reply is settings for the build maker. */

export type { ReadRequest };

export class RequestError extends Error {}

export async function readBuildRequest(
  user: User,
  text: string,
): Promise<{ request: ReadRequest; left: number } | { offTopic: true; left: number }> {
  let res: Response;
  try {
    res = await fetch("/api/build-request", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await user.getIdToken()}`,
      },
      body: JSON.stringify({ text }),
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

/** A request read on one page, waiting for the builder of the Warframe it names. */
const HANDOFF = "cephalon-forge:build-request";

export function handOff(request: ReadRequest, text: string) {
  sessionStorage.setItem(HANDOFF, JSON.stringify({ request, text }));
}

/** The request handed off for this Warframe, if any. Read during the first render. */
export function peekHandOff(warframeId: string): { request: ReadRequest; text: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(HANDOFF);
    if (!raw) return null;
    const value = JSON.parse(raw) as { request: ReadRequest; text: string };
    return value.request.warframe?.id === warframeId ? value : null;
  } catch {
    return null;
  }
}

export function clearHandOff() {
  sessionStorage.removeItem(HANDOFF);
}
