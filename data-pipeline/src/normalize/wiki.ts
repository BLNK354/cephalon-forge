import { z } from "zod";
import type { IssueLog } from "../issues";
import { parseLuaTable, type LuaValue } from "../lua-table";
import { WikiModSchema, WikiWeaponSchema, type WikiMod, type WikiWeapon } from "../raw-schemas";

/** The wiki's tables, indexed by DE's internal name (the source's `uniqueName`). */
export interface WikiData {
  weapons: Map<string, WikiWeapon>;
  mods: Map<string, WikiMod>;
}

export const EMPTY_WIKI: WikiData = { weapons: new Map(), mods: new Map() };

function entries(table: LuaValue, what: string): unknown[] {
  if (!table || typeof table !== "object" || Array.isArray(table)) {
    throw new Error(`${what}: expected a table of named entries`);
  }
  return Object.values(table);
}

function index<T extends { InternalName: string; Name: string }>(
  list: unknown[],
  schema: z.ZodType<T>,
  what: string,
  log: IssueLog,
): Map<string, T> {
  const out = new Map<string, T>();
  for (const raw of list) {
    const parsed = schema.safeParse(raw);
    // Entries without an internal name (a few wiki-only pages) can't be matched; skip them.
    if (!parsed.success) continue;
    const entry = parsed.data;
    if (out.has(entry.InternalName)) {
      log.warn("WIKI_DUPLICATE", `${what}: ${entry.InternalName} appears twice (${entry.Name})`);
    }
    out.set(entry.InternalName, entry);
  }
  return out;
}

/** Parses the wiki's Lua modules. `weapons` are the three weapon tables' text, `mods` the mod table's. */
export function readWiki(
  sources: { weapons: string[]; mods: string | null },
  log: IssueLog,
): WikiData {
  const weapons = new Map<string, WikiWeapon>();
  for (const text of sources.weapons) {
    const table = parseLuaTable(text);
    for (const [key, entry] of index(
      entries(table, "wiki weapons"),
      WikiWeaponSchema,
      "wiki weapons",
      log,
    )) {
      weapons.set(key, entry);
    }
  }
  let mods = new Map<string, WikiMod>();
  if (sources.mods) {
    const table = parseLuaTable(sources.mods);
    const modTable =
      table && typeof table === "object" && !Array.isArray(table) ? table.Mods : undefined;
    if (modTable === undefined) throw new Error("wiki mods: no Mods table");
    mods = index(entries(modTable, "wiki mods"), WikiModSchema, "wiki mods", log);
  }
  return { weapons, mods };
}
