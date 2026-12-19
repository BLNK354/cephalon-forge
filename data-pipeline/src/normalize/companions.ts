import type {
  Companion,
  CompanionMod,
  CompanionModCompatibility,
  Weapon,
} from "@cephalon-forge/shared";
import { COMPANION_MOD_GROUPS, LATER_COMPANION_TARGETS } from "../authored/companion-mod-groups";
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
const CLAW_TARGETS = new Set(["Claws", "Kavat Claws", "Kubrow Claws", "Helminth Claws"]);

type Excluded = { name: string; reason: string }[];

/** "Prisma Shade" and "Shade Prime" → "Shade", for mods that name a sentinel. */
function familyOf(name: string): string {
  return name.replace(/^Prisma /, "").replace(/ Prime$/, "");
}

const looseKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

/** Sentinels and beasts with fixed stats. Hounds and MOAs are built from parts (step 9). */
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
    if (!isSentinel && !isBeast) {
      if (raw.type === "Pets") {
        excluded.push({ name: raw.name, reason: "Hound or MOA (planned with Hounds and MOAs)" });
      } else if (raw.type === "Warframe") {
        excluded.push({ name: raw.name, reason: "part of a Warframe's ability" });
      }
      // Hound and MOA parts ("Pet Parts", "Pet Resource") aren't companions.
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
    if (LATER_COMPANION_TARGETS.has(m.compatName ?? "")) {
      excluded.push({ name: m.name, reason: "Hound or MOA mod (planned with Hounds and MOAs)" });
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
      isPrecept: /Precept/.test(raw.uniqueName),
      incompatibleModIds: [],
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
