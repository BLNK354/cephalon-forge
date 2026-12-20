import { LoadoutSummaryRequestSchema } from "@cephalon-forge/shared";
import { loadoutSummary } from "@/lib/loadoutSummary";

/*
 * How a loadout's pieces work together. Only a calculation: the loadout itself is private and
 * read in the browser, which sends its builds' mods here, where the game data is.
 */
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 100_000) return Response.json({ error: "Too large." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Not JSON." }, { status: 400 });
  }
  const parsed = LoadoutSummaryRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Malformed loadout." }, { status: 400 });
  return Response.json(loadoutSummary(parsed.data.pieces));
}
