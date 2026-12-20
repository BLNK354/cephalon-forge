import { MakeLoadoutRequestSchema } from "@cephalon-forge/shared";
import { makeLoadoutReply } from "@/lib/makeLoadout";

/*
 * Makes a whole loadout for one goal: one build per item, each by its own build maker.
 * Nothing is saved here; the browser shows the builds and saves them if the player wants.
 */
export const maxDuration = 30;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 2_000) return Response.json({ error: "Too large." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Not JSON." }, { status: 400 });
  }
  const parsed = MakeLoadoutRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Malformed request." }, { status: 400 });
  if (Object.keys(parsed.data.items).length === 0) {
    return Response.json({ error: "Choose at least one item." }, { status: 400 });
  }
  return Response.json(makeLoadoutReply(parsed.data));
}
