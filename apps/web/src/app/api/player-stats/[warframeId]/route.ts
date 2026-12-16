import { getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "@/lib/firebase/admin";
import { readPlayerStats } from "@/lib/communityStats/read";
import { engineCatalog } from "@/lib/engineCatalog";

/*
 * What liked player builds use for one Warframe (docs/plans/community-learning.md).
 * Vercel's cache answers repeat requests for 6 hours, so Firestore is read a few times
 * per Warframe a day, not once per visit. The counts only change once a day anyway.
 */
const CACHE = "public, s-maxage=21600, stale-while-revalidate=86400";

export async function GET(_request: Request, ctx: { params: Promise<{ warframeId: string }> }) {
  const { warframeId } = await ctx.params;
  // Only real Warframes, so nobody can make it read other documents.
  if (!engineCatalog.warframes.has(warframeId)) {
    return Response.json({ error: "No such Warframe." }, { status: 404 });
  }
  const app = getAdminApp();
  if (!app) {
    return Response.json({ error: "Player builds aren't counted yet." }, { status: 503 });
  }
  try {
    const reply = await readPlayerStats(getFirestore(app), warframeId);
    return Response.json(reply, { headers: { "Cache-Control": CACHE } });
  } catch (err) {
    console.error("player stats failed", err);
    return Response.json({ error: "Couldn't load player builds." }, { status: 500 });
  }
}
