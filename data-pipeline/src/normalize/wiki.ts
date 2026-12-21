import { z } from "zod";
import type { IssueLog } from "../issues";
import { parseLuaTable, type LuaValue } from "../lua-table";
import {
  WikiCompanionSchema,
  WikiModSchema,
  WikiWeaponSchema,
  type WikiCompanion,
  type WikiMod,
  type WikiWeapon,
} from "../raw-schemas";

/** The wiki's tables, indexed by DE's internal name (the source's `uniqueName`). */
export interface WikiData {
  weapons: Map<string, WikiWeapon>;
  /**
   * The same entries by name. A few share an internal name by mistake (the wiki gives Corvas
   * Prime the Corvas's), so a name match wins when the internal name's entry is another item.
   */
  weaponsByName: Map<string, WikiWeapon>;
  /**
   * Arch-guns as heavy weapons in normal missions ("Archgun (Atmosphere)"). They share their
   * internal name with the arch-gun, so they're kept apart.
   */
  atmosphere: Map<string, WikiWeapon>;
  /** By name: "Corvas Prime (Atmosphere)". */
  atmosphereByName: Map<string, WikiWeapon>;
  mods: Map<string, WikiMod>;
  companions: Map<string, WikiCompanion>;
}

/**
 * The entry for an item: by internal name, unless that entry is another item and one has its
 * name. With `anyByName`, an item without an entry of its own is also found by name (arch
 * weapons: the wiki leaves Mandonel's internal name out).
 */
export function wikiEntry<T extends { Name: string }>(
  byInternalName: Map<string, T>,
  byName: Map<string, T>,
  internalName: string,
  name: string,
  anyByName = false,
): T | undefined {
  const entry = byInternalName.get(internalName);
  if (entry && entry.Name === name) return entry;
  if (!entry && !anyByName) return undefined;
  return byName.get(name) ?? entry;
}

export const EMPTY_WIKI: WikiData = {
  weapons: new Map(),
  weaponsByName: new Map(),
  atmosphere: new Map(),
  atmosphereByName: new Map(),
  mods: new Map(),
  companions: new Map(),
};

const ATMOSPHERE_SLOT = "Archgun (Atmosphere)";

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

/**
 * Parses the wiki's Lua modules. `weapons` are the weapon tables' text (companion weapons
 * included), `mods` the mod table's and `companions` the companion table's.
 */
export function readWiki(
  sources: {
    weapons: string[];
    mods: string | null;
    companions?: string | null;
  },
  log: IssueLog,
): WikiData {
  const weapons = new Map<string, WikiWeapon>();
  const atmosphere = new Map<string, WikiWeapon>();
  const weaponsByName = new Map<string, WikiWeapon>();
  const atmosphereByName = new Map<string, WikiWeapon>();
  for (const text of sources.weapons) {
    const list = entries(parseLuaTable(text), "wiki weapons");
    const isAtmosphere = (e: unknown) =>
      !!e && typeof e === "object" && (e as { Slot?: unknown }).Slot === ATMOSPHERE_SLOT;
    for (const raw of list) {
      // Some entries have no internal name (Mandonel); they can still be found by name.
      const parsed = WikiWeaponSchema.safeParse(
        raw && typeof raw === "object" ? { InternalName: "(none)", ...raw } : raw,
      );
      if (!parsed.success) continue;
      if (isAtmosphere(raw)) {
        if (parsed.data.Class !== "Exalted Weapon")
          atmosphereByName.set(parsed.data.Name, parsed.data);
      } else {
        weaponsByName.set(parsed.data.Name, parsed.data);
      }
    }
    for (const [key, entry] of index(
      list.filter((e) => !isAtmosphere(e)),
      WikiWeaponSchema,
      "wiki weapons",
      log,
    )) {
      weapons.set(key, entry);
    }
    for (const [key, entry] of index(
      list.filter(isAtmosphere),
      WikiWeaponSchema,
      "wiki heavy weapons",
      log,
    )) {
      // Arquebex and similar are Exalted weapons that sit in the same table.
      if (entry.Class !== "Exalted Weapon") atmosphere.set(key, entry);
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
  let companions = new Map<string, WikiCompanion>();
  if (sources.companions) {
    const table = parseLuaTable(sources.companions);
    const list =
      table && typeof table === "object" && !Array.isArray(table) ? table.Companions : undefined;
    if (list === undefined) throw new Error("wiki companions: no Companions table");
    companions = index(
      entries(list, "wiki companions"),
      WikiCompanionSchema,
      "wiki companions",
      log,
    );
  }
  return {
    weapons,
    weaponsByName,
    atmosphere,
    atmosphereByName,
    mods,
    companions,
  };
}
