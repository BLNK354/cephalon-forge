import type {
  Companion,
  CompanionMod,
  CompanionModCompatibility,
  CompanionPart,
  ModularCompanion,
  Weapon,
} from "@cephalon-forge/shared";
import { COMPANION_MOD_GROUPS } from "../authored/companion-mod-groups";
import {
  COMPANION_PARTS,
  EXCLUSIVE_PRECEPTS,
  HOUND_BASE_STATS,
  HOUND_MODEL_WEAPONS,
  MOA_BASE_STATS,
  MODULAR_BASE_POLARITIES,
  wikiUrlFor,
} from "../authored/companion-parts";
import type { IssueLog } from "../issues";
import type { RawCompanion, RawMod, WikiMod } from "../raw-schemas";
import { slugify, stripGameMarkup, uniqueNameTail } from "../text";
import { normalizeTag } from "../authored/weapon-mod-groups";
import { weaponSourceVariantOf } from "./weapon-mods";
import type { WikiData } from "./wiki";

const SENTINEL_TYPE = "Sentinel";
/** Pets.json lists beasts as "Pets" in the KubrowPets category; Hounds and MOAs are parts. */
const BEAST_TYPE = "Pets";
const BEAST_CATEGORY = "KubrowPets";
const COMPANION_MOD_TYPE = "Companion Mod";
/** Pets.json files MOA and Hound parts as "Pet Resource"; their Models are "Pets". */
const PART_TYPE = "Pet Resource";
const CLAW_TARGETS = new Set(["Claws", "Kavat Claws", "Kubrow Claws", "Helminth Claws"]);

type Excluded = { name: string; reason: string }[];

/** "Prisma Shade" and "Shade Prime" → "Shade", for mods that name a sentinel. */
function familyOf(name: string): string {
  return name.replace(/^Prisma /, "").replace(/ Prime$/, "");
}

const looseKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

/** A MOA or Hound Model ("Para Moa", "Bhaira Hound"), by its path. */
function modularModelOf(raw: RawCompanion): ModularCompanion | null {
  if (raw.type !== BEAST_TYPE) return null;
  if (/\/MoaPets\/MoaPetParts\/MoaPetHead/.test(raw.uniqueName)) return "moa";
  if (/\/ZanukaPets\/ZanukaPetParts\/ZanukaPetPartHead/.test(raw.uniqueName)) return "hound";
  return null;
}

/** A MOA or Hound part, by its path. */
function modularPartOf(raw: RawCompanion): ModularCompanion | null {
  if (raw.type !== PART_TYPE) return null;
  if (raw.uniqueName.includes("/MoaPets/")) return "moa";
  if (raw.uniqueName.includes("/ZanukaPets/")) return "hound";
  return null;
}

/**
 * Sentinels and beasts with fixed stats, and MOA and Hound Models, whose other parts the
 * build picks (`normalizeCompanionParts`).
 */
export function normalizeCompanions(
  raws: RawCompanion[],
  weapons: Weapon[],
  wiki: WikiData,
  dataset: string,
  log: IssueLog,
): { companions: Companion[]; excluded: Excluded } {
  const companions: Companion[] = [];
  const excluded: Excluded = [];
  const claws = weapons.filter((w) => w.companion === "beast");
  // The wiki files Wyrm Prime under Wyrm's internal name, so fall back to the name.
  const wikiByName = new Map([...wiki.companions.values()].map((c) => [c.Name, c]));

  for (const raw of raws) {
    const category = (raw as { productCategory?: string }).productCategory;
    const isSentinel = raw.type === SENTINEL_TYPE;
    const isBeast = raw.type === BEAST_TYPE && category === BEAST_CATEGORY;
    const modular = modularModelOf(raw);
    if (modular) {
      companions.push(modularModel(raw, modular, weapons, wiki, dataset, log));
      continue;
    }
    if (!isSentinel && !isBeast) {
      if (raw.type === "Warframe") {
        excluded.push({ name: raw.name, reason: "part of a Warframe's ability" });
      } else if (raw.type === "Pets") {
        excluded.push({ name: raw.name, reason: "not a sentinel, beast, MOA or Hound" });
      }
      // MOA and Hound parts ("Pet Resource") are listed with `normalizeCompanionParts`.
      continue;
    }

    const byId = wiki.companions.get(raw.uniqueName);
    const info = byId?.Name === raw.name ? byId : (wikiByName.get(raw.name) ?? byId);
    if (!info) {
      log.warn("NOT_ON_WIKI", `Companion ${raw.name} (${raw.uniqueName}) has no wiki entry`);
      excluded.push({ name: raw.name, reason: `no wiki entry for ${raw.uniqueName}` });
      continue;
    }
    for (const field of ["health", "shield", "armor"] as const) {
      if (raw[field] === undefined) {
        log.error("MISSING_FIELD", `Companion ${raw.name}: ${field} missing`);
      }
    }

    let weaponId: string | null = null;
    if (isBeast) {
      // By the claws' users, or by name ("Crescent Claws"): the wiki lists Crescent
      // Vulpaphyla's claws as used by "Cresent Vulpaphyla".
      const own = claws.filter((w) => {
        const users = wiki.weapons.get(w.source.uniqueName)?.Users ?? [];
        return (
          users.some((u) => looseKey(u) === looseKey(raw.name)) ||
          w.name === `${raw.name.split(" ")[0]} Claws`
        );
      });
      if (own.length !== 1) {
        log.error("MISSING_REFERENCE", `Beast ${raw.name}: ${own.length} claws found, expected 1`);
      } else {
        weaponId = own[0]!.id;
      }
    }

    companions.push({
      id: slugify(raw.name),
      name: raw.name,
      type: info.Type,
      class: isSentinel ? "robotic" : "beast",
      compatibilityTags: [
        ...new Set((info.CompatibilityTags ?? []).map(normalizeTag).filter(Boolean)),
      ].sort(),
      description: stripGameMarkup(raw.description ?? ""),
      masteryRequirement: raw.masteryReq ?? 0,
      maxRank: 30,
      polarities: raw.polarities ?? [],
      stats: {
        health: raw.health ?? 0,
        shield: raw.shield ?? 0,
        armor: raw.armor ?? 0,
        energy: raw.power ?? 0,
      },
      // Update 37: beasts have their rank 30 health and shields from rank 0; sentinels
      // still grow (https://wiki.warframe.com/w/Sentinel, read 2026-12-18).
      statsGrowWithRank: isSentinel,
      weaponId,
      modular: null,
      isPrime: raw.isPrime ?? false,
      vaulted: raw.vaulted ?? null,
      releaseDate: raw.releaseDate ?? null,
      introducedIn: raw.introduced?.name ?? null,
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return { companions, excluded };
}

const MODULAR_TYPE: Record<ModularCompanion, string> = { moa: "MOA", hound: "Hound" };
const MODULAR_TAGS: Record<ModularCompanion, string[]> = {
  moa: COMPANION_MOD_GROUPS.Moa!,
  hound: COMPANION_MOD_GROUPS.Hound!,
};
const MODULAR_DESCRIPTION: Record<ModularCompanion, string> = {
  moa: "A MOA Model, built at Fortuna with a Core, a Gyro and a Bracket.",
  hound: "A Hound Model, built at Fortuna with a Core, a Bracket and a Stabilizer.",
};

/**
 * A MOA or Hound Model. Base stats and polarities are written by hand from the wiki
 * (`authored/companion-parts.ts`); the parts change them in the build.
 */
function modularModel(
  raw: RawCompanion,
  modular: ModularCompanion,
  weapons: Weapon[],
  wiki: WikiData,
  dataset: string,
  log: IssueLog,
): Companion {
  const info = wiki.companions.get(raw.uniqueName);
  if (!info) log.warn("NOT_ON_WIKI", `${raw.name} (${raw.uniqueName}) has no wiki entry`);
  const wikiTags = (info?.CompatibilityTags ?? []).map(normalizeTag).filter(Boolean);

  let weaponId: string | null = null;
  if (modular === "hound") {
    const name = HOUND_MODEL_WEAPONS[raw.name];
    const weapon = weapons.find((w) => w.name === name && w.companion === "robotic");
    if (!weapon) {
      log.error("MISSING_REFERENCE", `${raw.name}: its weapon "${name}" isn't in the catalog`);
    } else {
      weaponId = weapon.id;
    }
  }
  const stats = modular === "moa" ? MOA_BASE_STATS : HOUND_BASE_STATS;
  return {
    id: slugify(raw.name),
    name: raw.name,
    type: info?.Type ?? MODULAR_TYPE[modular],
    class: "robotic",
    compatibilityTags: [...new Set(wikiTags.length ? wikiTags : MODULAR_TAGS[modular])].sort(),
    description: MODULAR_DESCRIPTION[modular],
    masteryRequirement: raw.masteryReq ?? 0,
    maxRank: 30,
    polarities: [...MODULAR_BASE_POLARITIES],
    stats: { ...stats, energy: 0 },
    statsGrowWithRank: false,
    weaponId,
    modular,
    isPrime: false,
    vaulted: null,
    releaseDate: raw.releaseDate ?? null,
    introducedIn: raw.introduced?.name ?? null,
    wikiUrl: raw.wikiaUrl ?? null,
    source: { dataset, uniqueName: raw.uniqueName },
  };
}

/**
 * MOA Cores, Gyros and Brackets, and Hound Cores, Brackets and Stabilizers. The source
 * names them; their stats come from `authored/companion-parts.ts`, matched by name. A part
 * on either side without the other is an error.
 */
export function normalizeCompanionParts(
  raws: RawCompanion[],
  companionMods: CompanionMod[],
  dataset: string,
  log: IssueLog,
): CompanionPart[] {
  const authored = new Map(COMPANION_PARTS.map((p) => [p.name, p]));
  const modIds = new Map(companionMods.map((m) => [m.name, m.id]));
  const parts: CompanionPart[] = [];
  const seen = new Set<string>();
  for (const raw of raws) {
    const modular = modularPartOf(raw);
    if (!modular) continue;
    const entry = authored.get(raw.name);
    if (!entry || entry.modular !== modular) {
      log.error(
        "UNAUTHORED_PART",
        `${raw.name} (${raw.uniqueName}) has no stats in companion-parts.ts`,
      );
      continue;
    }
    seen.add(raw.name);
    let preceptModId: string | null = null;
    if (entry.precept) {
      preceptModId = modIds.get(entry.precept) ?? null;
      if (!preceptModId) {
        log.error("MISSING_REFERENCE", `${raw.name}: precept "${entry.precept}" not in catalog`);
      }
    }
    parts.push({
      id: slugify(raw.name),
      name: raw.name,
      modular,
      part: entry.part,
      description: stripGameMarkup(raw.description ?? ""),
      baseStats: entry.baseStats ?? null,
      statBonus: entry.statBonus,
      polarity: entry.polarity ?? null,
      preceptModId,
      wikiUrl: wikiUrlFor(entry.wikiPage),
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  // Only when the source lists parts at all (small test sources don't).
  const sourceHasParts = raws.some((r) => modularPartOf(r));
  for (const name of authored.keys()) {
    if (sourceHasParts && !seen.has(name)) {
      log.error(
        "UNAUTHORED_PART",
        `companion-parts.ts lists ${name}, which the source doesn't have`,
      );
    }
  }
  return parts;
}

/**
 * Mods for the companion itself (not its claws, which are weapon mods). Precepts are the
 * ones DE keeps with the companions' behaviours: their path names a precept folder.
 */
export function normalizeCompanionMods(
  raws: RawMod[],
  companions: Companion[],
  wiki: WikiData,
  dataset: string,
  log: IssueLog,
): { mods: CompanionMod[]; excluded: Excluded } {
  const excluded: Excluded = [];
  const list = raws.filter((m) => {
    if (m.type !== COMPANION_MOD_TYPE || CLAW_TARGETS.has(m.compatName ?? "")) return false;
    if (m.compatName === "ANY") {
      excluded.push({ name: m.name, reason: "companion weapon Riven (not supported yet)" });
      return false;
    }
    return true;
  });

  const wikiByName = new Map<string, WikiMod>();
  for (const entry of wiki.mods.values()) wikiByName.set(entry.Name, entry);
  const wikiFor = (raw: RawMod) => wiki.mods.get(raw.uniqueName) ?? wikiByName.get(raw.name);

  const counts = new Map<string, number>();
  for (const m of list) counts.set(slugify(m.name), (counts.get(slugify(m.name)) ?? 0) + 1);

  const wikiEntries: (WikiMod | undefined)[] = [];
  const mods = list.map((raw): CompanionMod => {
    const slug = slugify(raw.name);
    const id = counts.get(slug)! > 1 ? `${slug}-${uniqueNameTail(raw.uniqueName)}` : slug;
    for (const field of ["polarity", "rarity", "baseDrain", "fusionLimit"] as const) {
      if (raw[field] === undefined) log.error("MISSING_FIELD", `Mod ${raw.name}: ${field} missing`);
    }
    const wikiMod = wikiFor(raw);
    wikiEntries.push(wikiMod);
    const target = raw.compatName ?? "";
    const wikiTags = (wikiMod?.CompatibilityTags ?? []).map(normalizeTag).filter(Boolean);

    let compatibility: CompanionModCompatibility = { kind: "unresolved", sourceTarget: target };
    const group = COMPANION_MOD_GROUPS[target];
    if (group) {
      compatibility = {
        kind: "rule",
        companionIds: null,
        anyOfTags: [...new Set(wikiTags.length ? wikiTags : group)].sort(),
      };
    } else {
      const named = companions.filter(
        (c) => c.name === target || familyOf(c.name) === familyOf(target),
      );
      if (named.length) {
        compatibility = {
          kind: "rule",
          companionIds: named.map((c) => c.id).sort(),
          anyOfTags: [],
        };
      }
    }
    if (compatibility.kind === "unresolved") {
      log.warn(
        "UNRESOLVED_MOD_TARGET",
        `Companion mod ${raw.name} (${id}): target "${target}" isn't a known group or companion`,
      );
    }

    return {
      id,
      name: raw.name,
      polarity: raw.polarity ?? "unknown",
      rarity: raw.rarity ?? "unknown",
      baseDrain: raw.baseDrain ?? 0,
      maxRank: raw.fusionLimit ?? 0,
      compatibility,
      // Hard Engage, a MOA precept, lives outside the precept folders.
      isPrecept: /Precept/.test(raw.uniqueName) || raw.name in EXCLUSIVE_PRECEPTS,
      incompatibleModIds: [],
      exclusiveGroup: EXCLUSIVE_PRECEPTS[raw.name] ?? null,
      sourceVariant: weaponSourceVariantOf(raw.uniqueName),
      rankDescriptions: raw.levelStats?.map((l) => l.stats.map(stripGameMarkup)) ?? null,
      sourceFlags: {
        isExilus: raw.isExilus ?? false,
        isUtility: raw.isUtility ?? false,
        isAugment: raw.isAugment ?? false,
        excludeFromCodex: raw.excludeFromCodex ?? false,
      },
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    };
  });

  // Pairs the wiki says can't be equipped together (Link Vitality and Enhanced Vitality),
  // by name, in both directions.
  const idsByName = new Map(mods.map((m) => [m.name.toLowerCase(), m.id]));
  const clashes = new Map<string, Set<string>>(mods.map((m) => [m.id, new Set<string>()]));
  mods.forEach((m, i) => {
    for (const listed of wikiEntries[i]?.Incompatible ?? []) {
      const other = idsByName.get(listed.toLowerCase());
      if (!other || other === m.id) continue;
      clashes.get(m.id)!.add(other);
      clashes.get(other)!.add(m.id);
    }
  });
  for (const m of mods) m.incompatibleModIds = [...clashes.get(m.id)!].sort();
  return { mods, excluded };
}
