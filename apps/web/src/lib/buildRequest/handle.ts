import type { BuildGoal } from "@cephalon-forge/shared";
import { spendAi } from "../aiLimits";
import { readWithAi } from "./ai";
import { findMods, findWarframe, type Named } from "./names";

/*
 * POST /api/build-request: a signed-in player's typed request, read by the AI into the
 * build maker's settings. The player checks them before anything is made.
 * Sign-in and limits are in aiLimits.ts.
 */

export const MAX_TEXT = 300;

/** What the player sees to check, in game ids. */
export interface ReadRequest {
  warframe: Named | null;
  /** The name the AI wrote, when it isn't a Warframe in the game data. */
  unknownWarframe: string | null;
  goal: BuildGoal | null;
  maxForma: number | null;
  include: Named[];
  exclude: Named[];
  /** Mod names that match nothing. */
  unknownMods: string[];
}

export type BuildRequestReply =
  | { request: ReadRequest; left: number }
  | { offTopic: true; left: number }
  | { error: string; wait?: number };

export async function handleBuildRequest(request: Request): Promise<Response> {
  const reply = (status: number, body: BuildRequestReply) => Response.json(body, { status });
  try {
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) return reply(400, { error: "Type what you want the build to do." });
    if (text.length > MAX_TEXT) {
      return reply(400, { error: `Keep it under ${MAX_TEXT} characters.` });
    }

    const spend = await spendAi(request, "request");
    if ("error" in spend) return reply(spend.status, { error: spend.error, wait: spend.wait });

    let reading;
    try {
      reading = await readWithAi(text);
    } catch (err) {
      console.error("build request failed", err);
      await spend.giveBack();
      return reply(502, {
        error: "The AI didn't answer in time. This doesn't count toward your limit. Try again.",
      });
    }
    if (reading.offTopic) return reply(200, { offTopic: true, left: spend.left });

    const warframe = reading.warframe ? findWarframe(reading.warframe) : null;
    const include = findMods(reading.includeMods);
    const exclude = findMods(reading.excludeMods);
    return reply(200, {
      left: spend.left,
      request: {
        warframe,
        unknownWarframe: reading.warframe && !warframe ? reading.warframe.slice(0, 60) : null,
        goal: reading.goal,
        maxForma: reading.maxForma === null ? null : Math.min(reading.maxForma, 10),
        include: include.found,
        exclude: exclude.found.filter((m) => !include.found.some((i) => i.id === m.id)),
        unknownMods: [...include.unknown, ...exclude.unknown],
      },
    });
  } catch (err) {
    console.error("build request failed", err);
    return reply(500, { error: "Something went wrong. Please try again." });
  }
}
