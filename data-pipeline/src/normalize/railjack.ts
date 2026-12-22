import {
  DAMAGE_TYPES,
  type Damage,
  type DamageType,
  type PlexusGroup,
  type PlexusMod,
  type Railjack,
  type RailjackArmament,
  type RailjackHouse,
} from "@cephalon-forge/shared";
import { PLEXUS_ABILITY_TYPES, RAILJACK } from "../authored/railjack";
import type { IssueLog } from "../issues";
import { parseLuaTable, type LuaValue } from "../lua-table";
import type { RawMod, RawWeapon } from "../raw-schemas";
import { slugify, stripGameMarkup } from "../text";
import { clean } from "./weapons";

/** Plexus mods sit in Mods.json with this type. "Unfused Artifact" entries are random rolls. */
export const PLEXUS_MOD_TYPE = "Plexus Mod";
const UNFUSED = "Unfused Artifact";

/** Railjack turrets sit in Railjack.json under this folder; countermeasures aren't armaments. */
const CREWSHIP = "/Lotus/Weapons/CrewShip/";
const COUNTERMEASURES = "/Lotus/Weapons/CrewShip/Countermeasures/";

const wikiUrl = (name: string) => `https://wiki.warframe.com/w/${name.replace(/ /g, "_")}`;

/** Battle mods sit in the Abilities folder, Tactical in Tactical; auras add capacity. */
function plexusGroup(raw: RawMod): PlexusGroup {
  const folder = raw.uniqueName.split("/")[5];
  if (folder === "Abilities") return "battle";
  if (folder === "Tactical") return "tactical";
  return (raw.baseDrain ?? 0) < 0 ? "aura" : "integrated";
}

/** Integrated, aura, Battle and Tactical mods for the Plexus. */
export function normalizePlexusMods(raws: RawMod[], dataset: string, log: IssueLog): PlexusMod[] {
  const mods: PlexusMod[] = [];
  for (const raw of raws) {
    if (raw.type !== PLEXUS_MOD_TYPE || raw.name === UNFUSED) continue;
    const group = plexusGroup(raw);
    const abilityType =
      group === "battle" || group === "tactical" ? (PLEXUS_ABILITY_TYPES[raw.name] ?? null) : null;
    if ((group === "battle" || group === "tactical") && !abilityType) {
      log.error("MISSING_FIELD", `Plexus mod ${raw.name}: no Defensive, Offensive or Super type`);
      continue;
    }
    for (const field of ["polarity", "rarity", "baseDrain", "fusionLimit"] as const) {
      if (raw[field] === undefined) log.error("MISSING_FIELD", `Mod ${raw.name}: ${field} missing`);
    }
    const maxRank = raw.fusionLimit ?? 0;
    // The source lists ranks past the max (as if Plexus mods could go further); they can't.
    const rankDescriptions =
      raw.levelStats
        ?.slice(0, maxRank + 1)
        .map((l) => l.stats.flatMap((s) => stripGameMarkup(s).split("\n")).filter(Boolean)) ?? null;
    if (!rankDescriptions || rankDescriptions.length !== maxRank + 1) {
      log.error("MISSING_FIELD", `Plexus mod ${raw.name}: no text for every rank`);
      continue;
    }
    mods.push({
      id: slugify(raw.name),
      name: raw.name,
      polarity: raw.polarity ?? "unknown",
      rarity: raw.rarity ?? "unknown",
      baseDrain: raw.baseDrain ?? 0,
      maxRank,
      group,
      abilityType,
      sourceVariant: "standard",
      rankDescriptions,
      sourceFlags: {
        isExilus: raw.isExilus ?? false,
        isUtility: raw.isUtility ?? false,
        isAugment: raw.isAugment ?? false,
        excludeFromCodex: raw.excludeFromCodex ?? false,
      },
      wikiUrl: raw.wikiaUrl ?? wikiUrl(raw.name),
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return mods.sort((a, b) => a.name.localeCompare(b.name));
}

/** The source title-cases Roman numerals ("Mk Iii"). */
function fixName(name: string): string {
  return name.replace(/\bMk (I{1,3}|Iv)$/i, (_, n: string) => `Mk ${n.toUpperCase()}`);
}

const MARKS: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4 };

function houseMarkFamily(name: string): { house: RailjackHouse; mark: number; family: string } {
  const words = name.split(" ");
  const first = words[0]!.toLowerCase();
  const house = (["lavan", "vidar", "zetki"] as const).find((h) => h === first) ?? "sigma";
  const mk = name.match(/ Mk (I{1,3}|IV)$/);
  const mark = mk ? MARKS[mk[1]!]! : 0;
  const family = name
    .replace(/ Mk (I{1,3}|IV)$/, "")
    .replace(/^(Lavan|Vidar|Zetki) /, "")
    .trim();
  return { house, mark, family };
}

function damageOf(raw: Record<string, number>, where: string, log: IssueLog): Damage {
  const known = new Set<string>(DAMAGE_TYPES);
  const damage: Damage = {};
  for (const [type, amount] of Object.entries(raw)) {
    const key = type.toLowerCase();
    if (!amount || key === "total") continue;
    if (!known.has(key)) {
      log.warn("UNKNOWN_DAMAGE_TYPE", `${where}: damage type "${type}" (${amount}) is left out`);
      continue;
    }
    damage[key as DamageType] = clean(amount);
  }
  return damage;
}

const num = (v: LuaValue | undefined): number | null => (typeof v === "number" ? v : null);
const str = (v: LuaValue | undefined): string | null => (typeof v === "string" ? v : null);
const obj = (v: LuaValue | undefined): Record<string, LuaValue> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? v : null;

/**
 * The pilot and gunner turrets from Railjack.json, and the ordnance and forward artillery from
 * the wiki's Module:Weapons/data/railjack, which the source doesn't have.
 */
export function normalizeRailjackArmaments(
  raws: RawWeapon[],
  wikiLua: string | null,
  dataset: string,
  wikiDataset: string,
  log: IssueLog,
): RailjackArmament[] {
  const list: RailjackArmament[] = [];
  for (const raw of raws) {
    if (!raw.uniqueName.startsWith(CREWSHIP) || raw.uniqueName.startsWith(COUNTERMEASURES)) {
      continue;
    }
    const name = fixName(raw.name);
    if (!raw.damage || raw.fireRate === undefined) {
      log.error("MISSING_FIELD", `Railjack turret ${name}: no damage or fire rate`);
      continue;
    }
    list.push({
      id: slugify(name),
      name,
      slot: "turret",
      ...houseMarkFamily(name),
      description: raw.description ?? "",
      trigger: raw.trigger ?? "Auto",
      fireRate: clean(raw.fireRate),
      chargeTime: null,
      multishot: raw.multishot ?? 1,
      damage: damageOf(raw.damage, name, log),
      criticalChance: clean(raw.criticalChance ?? 0),
      criticalMultiplier: clean(raw.criticalMultiplier ?? 1),
      statusChance: clean(raw.procChance ?? 0),
      ammo: null,
      reloadTime: null,
      wikiUrl: wikiUrl(houseMarkFamily(name).family),
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }

  if (!wikiLua) {
    log.error("MISSING_FIELD", "No Module:Weapons/data/railjack: no ordnance or artillery");
  } else {
    const table = obj(parseLuaTable(wikiLua)) ?? {};
    for (const value of Object.values(table)) {
      const entry = obj(value);
      if (!entry) continue;
      const name = str(entry.Name);
      const cls = str(entry.Class);
      const slot =
        cls === "Ordnance" ? "ordnance" : name === "Tunguska Cannon" ? "artillery" : null;
      if (!name || !slot) continue;
      const attacks = entry.Attacks;
      const attack = Array.isArray(attacks) ? obj(attacks[0]) : null;
      const rawDamage = obj(attack?.Damage);
      const fireRate = num(attack?.FireRate);
      if (!attack || !rawDamage || !fireRate) {
        log.error("MISSING_FIELD", `Railjack ${slot} ${name}: no attack on the wiki`);
        continue;
      }
      const { house, mark, family } = houseMarkFamily(name);
      list.push({
        id: slugify(name),
        name,
        slot,
        house,
        mark,
        family: str(entry.Family) ?? family,
        description: "",
        trigger: str(entry.Trigger) ?? "Semi-Auto",
        fireRate,
        chargeTime: num(attack.ChargeTime),
        multishot: num(attack.Multishot) ?? 1,
        damage: damageOf(rawDamage as Record<string, number>, name, log),
        criticalChance: num(attack.CritChance) ?? 0,
        criticalMultiplier: num(attack.CritMultiplier) ?? 1,
        statusChance: num(attack.StatusChance) ?? 0,
        ammo: num(entry.AmmoMax),
        reloadTime: num(entry.Reload),
        wikiUrl: wikiUrl(str(entry.Link) ?? name),
        source: { dataset: wikiDataset, uniqueName: str(entry.InternalName) ?? `wiki:${name}` },
      });
    }
  }
  const order = { turret: 0, ordnance: 1, artillery: 2 };
  return list.sort((a, b) => order[a.slot] - order[b.slot] || a.name.localeCompare(b.name));
}

/** The Railjack, written by hand (authored/railjack.ts). */
export function railjackItems(wikiDataset: string): Railjack[] {
  return [
    {
      ...RAILJACK,
      source: { dataset: wikiDataset, uniqueName: "/Lotus/Types/Game/CrewShip/Ships/RailJack" },
    },
  ];
}
