import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { getAdminApp } from "./firebase/admin";
import { aiReady } from "./workersAi";

/*
 * Who may use the AI, and how often. Limits keep the site on Cloudflare's free plan
 * (10,000 "neurons" a day): a few per player per day for each feature, a wait between
 * them, and one cap for the whole site. Counts live in `aiUsage`, which firestore.rules
 * lets no browser read or write.
 */

/** In units of one typed request (about 8 of Cloudflare's 10,000 free daily "neurons"). */
const SITE_UNITS_PER_DAY = 1000;
const WAIT_SECONDS = 10;

const FEATURES = {
  request: { perDay: 10, units: 1, doc: (uid: string) => uid, plural: "typed requests" },
  // A question sends the whole facts sheet, so it costs about twice as much.
  question: {
    perDay: 10,
    units: 2,
    doc: (uid: string) => `${uid}-questions`,
    plural: "questions",
  },
};
export type AiFeature = keyof typeof FEATURES;

export type Refusal = { status: number; error: string; wait?: number };
export type Spend = { left: number; giveBack: () => Promise<void> };

const today = () => new Date().toISOString().slice(0, 10);

/** Counts one use before the AI is asked, so two at once can't both slip under a limit. */
function reserve(db: Firestore, uid: string, feature: AiFeature): Promise<Refusal | number> {
  const { perDay, units, doc, plural } = FEATURES[feature];
  const day = today();
  const player = db.collection("aiUsage").doc(doc(uid));
  const site = db.collection("aiUsage").doc(`site-${day}`);
  return db.runTransaction(async (t) => {
    const [p, s] = await Promise.all([t.get(player), t.get(site)]);
    const mine = p.data() as { day: string; count: number; lastAt: number } | undefined;
    const count = mine?.day === day ? mine.count : 0;
    const now = Date.now();
    const wait = mine ? Math.ceil((mine.lastAt + WAIT_SECONDS * 1000 - now) / 1000) : 0;
    if (wait > 0) return { status: 429, error: `Wait ${wait} seconds before the next one.`, wait };
    if (count >= perDay) {
      return { status: 429, error: `That's all your ${plural} for today. Try again tomorrow.` };
    }
    if (((s.data()?.count as number | undefined) ?? 0) + units > SITE_UNITS_PER_DAY) {
      return {
        status: 429,
        error: "The site's AI answers are used up for today. Try again tomorrow.",
      };
    }
    t.set(player, { day, count: count + 1, lastAt: now });
    t.set(site, { count: FieldValue.increment(units) }, { merge: true });
    return perDay - count - 1;
  });
}

/**
 * Checks the sign-in and the limits, and counts one use. `giveBack` uncounts it, for when
 * the AI couldn't answer.
 */
export async function spendAi(request: Request, feature: AiFeature): Promise<Refusal | Spend> {
  const app = getAdminApp();
  if (!app || !aiReady()) {
    return {
      status: 503,
      error: `${FEATURES[feature].plural} aren't set up yet.`.replace(/^./, (c) => c.toUpperCase()),
    };
  }
  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  let uid: string;
  try {
    ({ uid } = await getAuth(app).verifyIdToken(token ?? ""));
  } catch {
    return { status: 401, error: "Sign in to use this." };
  }
  const db = getFirestore(app);
  const reserved = await reserve(db, uid, feature);
  if (typeof reserved !== "number") return reserved;
  return {
    left: reserved,
    giveBack: async () => {
      await Promise.all([
        db
          .collection("aiUsage")
          .doc(FEATURES[feature].doc(uid))
          .update({ count: FieldValue.increment(-1), lastAt: 0 }),
        db
          .collection("aiUsage")
          .doc(`site-${today()}`)
          .update({ count: FieldValue.increment(-FEATURES[feature].units) }),
      ]).catch(() => {});
    },
  };
}
