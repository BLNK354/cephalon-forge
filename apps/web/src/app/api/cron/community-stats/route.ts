import { timingSafeEqual } from "node:crypto";
import { getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "@/lib/firebase/admin";
import { runCommunityStats } from "@/lib/communityStats/job";

// Reading and counting every public build. Well inside a minute at 10,000 builds.
export const maxDuration = 60;

/** Same length and bytes, without leaking how much matched through timing. */
function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The daily count of what liked player builds use. Vercel's scheduler calls it once a day
 * (apps/web/vercel.json) with `Authorization: Bearer <CRON_SECRET>`; nobody else can.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const app = getAdminApp();
  if (!secret || !app) {
    return Response.json({ error: "The daily count isn't set up yet." }, { status: 503 });
  }
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ error: "Not allowed." }, { status: 401 });
  }
  try {
    const report = await runCommunityStats(getFirestore(app));
    return Response.json(report);
  } catch (err) {
    console.error("community stats failed", err);
    return Response.json({ error: "The daily count failed." }, { status: 500 });
  }
}
