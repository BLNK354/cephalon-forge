import { getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "@/lib/firebase/admin";
import { readWeaponPlayerStats } from "@/lib/communityStats/read";
import { weaponEngineCatalog } from "@/lib/engineCatalog";

/*
 * What liked player builds use for one weapon. Cached like the Warframe counts
 * (../../[warframeId]/route.ts): they only change once a day.
 */
const CACHE = "public, s-maxage=21600, stale-while-revalidate=86400";

export async function GET(_request: Request, ctx: { params: Promise<{ weaponId: string }> }) {
  const { weaponId } = await ctx.params;
  // Only real weapons, so nobody can make it read other documents.
  if (!weaponEngineCatalog.weapons.has(weaponId)) {
    return Response.json({ error: "No such weapon." }, { status: 404 });
  }
  const app = getAdminApp();
  if (!app) {
    return Response.json({ error: "Player builds aren't counted yet." }, { status: 503 });
  }
  try {
    const reply = await readWeaponPlayerStats(getFirestore(app), weaponId);
    return Response.json(reply, { headers: { "Cache-Control": CACHE } });
  } catch (err) {
    console.error("weapon player stats failed", err);
    return Response.json({ error: "Couldn't load player builds." }, { status: 500 });
  }
}
