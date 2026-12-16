import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import type { BuildGoal } from "@cephalon-forge/shared";
import { getAdminApp } from "../firebase/admin";
import { aiReady, readWithAi } from "./ai";
import { findMods, findWarframe, type Named } from "./names";

/*
 * POST /api/build-request: a signed-in player's typed request, read by the AI into the
 * build maker's settings. The player checks them before anything is made.
 *
 * Limits keep the site on Cloudflare's free plan (about 1,200 requests a day): a few
 * per player per day, a wait between them, and a cap for the whole site. Counts live in
 * `aiUsage`, which firestore.rules lets no browser read or write.
 */

export const MAX_TEXT = 300;
const PER_PLAYER_PER_DAY = 10;
const SITE_PER_DAY = 500;
const WAIT_SECONDS = 10;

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

const today = () => new Date().toISOString().slice(0, 10);

type Reservation = { ok: true; left: number } | { ok: false; status: number; body: BuildRequestReply };

/** Counts a request before it's sent, so two at once can't both slip under a limit. */
function reserve(db: Firestore, uid: string): Promise<Reservation> {
  const day = today();
  const player = db.collection("aiUsage").doc(uid);
  const site = db.collection("aiUsage").doc(`site-${day}`);
  return db.runTransaction(async (t) => {
    const [p, s] = await Promise.all([t.get(player), t.get(site)]);
    const mine = p.data() as { day: string; count: number; lastAt: number } | undefined;
    const count = mine?.day === day ? mine.count : 0;
    const now = Date.now();
    const wait = mine ? Math.ceil((mine.lastAt + WAIT_SECONDS * 1000 - now) / 1000) : 0;
    if (wait > 0) {
      return {
        ok: false,
        status: 429,
        body: { error: `Wait ${wait} seconds before the next request.`, wait },
      };
    }
    if (count >= PER_PLAYER_PER_DAY) {
      return {
        ok: false,
        status: 429,
        body: { error: "That's all your typed requests for today. Try again tomorrow." },
      };
    }
    if (((s.data()?.count as number | undefined) ?? 0) >= SITE_PER_DAY) {
      return {
        ok: false,
        status: 429,
        body: { error: "Typed requests are used up for today. Try again tomorrow." },
      };
    }
    t.set(player, { day, count: count + 1, lastAt: now });
    t.set(site, { count: FieldValue.increment(1) }, { merge: true });
    return { ok: true, left: PER_PLAYER_PER_DAY - count - 1 };
  });
}

/** Gives a request back when the AI couldn't answer it. */
async function release(db: Firestore, uid: string) {
  await Promise.all([
    db.collection("aiUsage").doc(uid).update({ count: FieldValue.increment(-1), lastAt: 0 }),
    db
      .collection("aiUsage")
      .doc(`site-${today()}`)
      .update({ count: FieldValue.increment(-1) }),
  ]);
}

export async function handleBuildRequest(request: Request): Promise<Response> {
  const reply = (status: number, body: BuildRequestReply) => Response.json(body, { status });
  try {
    const app = getAdminApp();
    if (!app || !aiReady()) return reply(503, { error: "Typed requests aren't set up yet." });

    const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    let uid: string;
    try {
      ({ uid } = await getAuth(app).verifyIdToken(token ?? ""));
    } catch {
      return reply(401, { error: "Sign in to type a request." });
    }

    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) return reply(400, { error: "Type what you want the build to do." });
    if (text.length > MAX_TEXT) {
      return reply(400, { error: `Keep it under ${MAX_TEXT} characters.` });
    }

    const db = getFirestore(app);
    const reserved = await reserve(db, uid);
    if (!reserved.ok) return reply(reserved.status, reserved.body);

    let reading;
    try {
      reading = await readWithAi(text);
    } catch (err) {
      console.error("build request failed", err);
      await release(db, uid).catch(() => {});
      return reply(502, {
        error: "The AI didn't answer in time. This doesn't count toward your limit. Try again.",
      });
    }
    if (reading.offTopic) return reply(200, { offTopic: true, left: reserved.left });

    const warframe = reading.warframe ? findWarframe(reading.warframe) : null;
    const include = findMods(reading.includeMods);
    const exclude = findMods(reading.excludeMods);
    return reply(200, {
      left: reserved.left,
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
