import type {
  ModSourceVariantSchema,
  Weapon,
  WeaponMod,
  WeaponModCompatibility,
  WeaponSlot,
} from "@cephalon-forge/shared";
import type { z } from "zod";
import {
  WEAPON_MOD_GROUPS,
  WEAPON_MOD_TARGET_ALIASES,
  normalizeTag,
} from "../authored/weapon-mod-groups";
import type { IssueLog } from "../issues";
import type { RawMod, WikiMod } from "../raw-schemas";
import { slugify, stripGameMarkup, uniqueNameTail } from "../text";
import type { WikiData } from "./wiki";

type Category = WeaponMod["category"];
type SourceVariant = z.infer<typeof ModSourceVariantSchema>;

const CATEGORY_BY_TYPE: Record<string, Category> = {
  "Primary Mod": "primary",
  "Shotgun Mod": "primary",
  "Secondary Mod": "secondary",
  "Melee Mod": "melee",
  "Stance Mod": "stance",
  /** A beast's claws take a posture in their stance slot. */
  "Posture Mod": "stance",
  "Arch-Gun Mod": "arch-gun",
  "Arch-Melee Mod": "arch-melee",
};

/**
 * Beast claw mods are companion mods in the source; their target says which claws.
 * Written by hand from https://wiki.warframe.com/w/Beast_Claws_Mods (read 2026-12-18); the
 * tags are the claws' own, from the wiki's companion weapon table.
 */
const CLAW_TARGET_TAGS: Record<string, string> = {
  Claws: "BEAST_WEAPON",
  "Kavat Claws": "KAVAT_WEAPON",
  "Kubrow Claws": "KUBROW_WEAPON",
  "Helminth Claws": "HELMINTH_WEAPON",
};
/** Claws take only beast claw mods, so every other melee mod leaves them out. */
const BEAST_CLAWS_TAG = "BEAST_WEAPON";

function categoryOf(raw: RawMod): Category | undefined {
  if (raw.type === "Companion Mod") {
    return CLAW_TARGET_TAGS[raw.compatName ?? ""] ? "melee" : undefined;
  }
  return CATEGORY_BY_TYPE[raw.type];
}

const slotOf = (category: Category): WeaponSlot => (category === "stance" ? "melee" : category);

/** Like the Warframe mods' variant, from the source path. Anything unrecognised is "other". */
export function weaponSourceVariantOf(uniqueName: string): SourceVariant {
  if (/\/PvPMods\/|PvPAugment/.test(uniqueName)) return "pvp";
  if (/\/Beginner\//.test(uniqueName)) return "beginner";
  if (/\/Intermediate\//.test(uniqueName)) return "intermediate";
  if (/\/Expert\//.test(uniqueName)) return "expert";
  if (
    /^\/Lotus\/Upgrades\/Mods\//.test(uniqueName) ||
    /^\/Lotus\/Weapons\/Tenno\/Melee\/MeleeTrees\//.test(uniqueName) ||
    /^\/Lotus\/Upgrades\/Grimoire\//.test(uniqueName) ||
    // Tennokai mods and weapon augments that live with their weapon.
    /^\/Lotus\/Upgrades\/EmpoweredHeavyMelee\//.test(uniqueName) ||
    /^\/Lotus\/Weapons\/Tenno\/.+Augment$/.test(uniqueName) ||
    // Postures and a few beast claw mods live with the companions.
    /^\/Lotus\/Types\/Friendly\/Pets\//.test(uniqueName)
  ) {
    return "standard";
  }
  return "other";
}

/**
 * Weapons a target names: a whole family ("Burston" → Burston, Burston Prime) or one weapon.
 * Looks in the mod's own slot first, then the others: Detron and Embolist are secondaries
 * that take shotgun and rifle augments.
 */
function weaponsNamed(target: string, slot: WeaponSlot, weapons: Weapon[]): Weapon[] {
  const name = WEAPON_MOD_TARGET_ALIASES[target] ?? target;
  const match = (list: Weapon[]) => {
    const family = list.filter((w) => w.familyName === name);
    return family.length ? family : list.filter((w) => w.name === name);
  };
  const own = match(weapons.filter((w) => w.slot === slot));
  if (own.length) return own;
  const elsewhere = match(weapons);
  // Only when every match is in one slot, so the rule stays one slot.
  return new Set(elsewhere.map((w) => w.slot)).size === 1 ? elsewhere : [];
}

/** "Dual Daggers" ~ "Dual Daggers", "Swords" ~ "Sword", "Staves" ~ "Staff". */
function sameClass(target: string, className: string): boolean {
  const key = (v: string) =>
    v
      .toLowerCase()
      .replace(/staves|staff/g, "staff")
      .split(/\s+/)
      .map((word) => word.replace(/s$/, ""))
      .join(" ");
  return key(target) === key(className);
}

export function normalizeWeaponMods(
  raws: RawMod[],
  weapons: Weapon[],
  wiki: WikiData,
  dataset: string,
  log: IssueLog,
): WeaponMod[] {
  const weaponMods = raws.filter((m) => categoryOf(m) !== undefined);

  // Flawed and other copies share a name but not an internal name; they take the
  // wiki entry of the same name when theirs is missing.
  const wikiByName = new Map<string, WikiMod | null>();
  for (const entry of wiki.mods.values()) {
    wikiByName.set(entry.Name, wikiByName.has(entry.Name) ? null : entry);
  }
  const wikiFor = (raw: RawMod) =>
    wiki.mods.get(raw.uniqueName) ?? wikiByName.get(raw.name) ?? undefined;

  // Melee class names ("Polearms", "Dual Daggers") → the stance tag weapons of that class
  // carry ("POLEARMS_STANCE"), learnt from the stances themselves.
  const stanceTagByTarget = new Map<string, string>();
  for (const raw of weaponMods) {
    if (raw.type !== "Stance Mod" || !raw.compatName) continue;
    const tags = (wikiFor(raw)?.CompatibilityTags ?? []).map(normalizeTag);
    if (tags.length === 1) stanceTagByTarget.set(raw.compatName, tags[0]!);
  }

  // Same id rules as Warframe mods: the name, a variant suffix only when names clash,
  // and the uniqueName tail for anything still clashing.
  const countBy = (ids: string[]) => {
    const m = new Map<string, number>();
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  };
  const nameCounts = countBy(weaponMods.map((m) => slugify(m.name)));
  const baseIds = weaponMods.map((m) => {
    const slug = slugify(m.name);
    const variant = weaponSourceVariantOf(m.uniqueName);
    return nameCounts.get(slug)! > 1 && variant !== "standard" ? `${slug}-${variant}` : slug;
  });
  const counts = countBy(baseIds);

  const wikiEntries: (WikiMod | undefined)[] = [];
  const mods = weaponMods.map((raw, index): WeaponMod => {
    const base = baseIds[index]!;
    const id = counts.get(base)! > 1 ? `${base}-${uniqueNameTail(raw.uniqueName)}` : base;
    const category = categoryOf(raw)!;
    const slot = slotOf(category);
    const clawTag = raw.type === "Companion Mod" ? CLAW_TARGET_TAGS[raw.compatName ?? ""] : null;

    for (const field of ["polarity", "rarity", "baseDrain", "fusionLimit"] as const) {
      if (raw[field] === undefined) log.error("MISSING_FIELD", `Mod ${raw.name}: ${field} missing`);
    }

    const wikiMod = wikiFor(raw);
    wikiEntries.push(wikiMod);
    const wikiAnyOf = (wikiMod?.CompatibilityTags ?? []).map(normalizeTag).filter(Boolean);
    const wikiExcluded = (wikiMod?.IncompatibilityTags ?? []).map(normalizeTag).filter(Boolean);
    const target = raw.compatName ?? "";

    let compatibility: WeaponModCompatibility = { kind: "unresolved", sourceTarget: target };
    const rule = (
      fields: Partial<Extract<WeaponModCompatibility, { kind: "rule" }>>,
      useWikiTags = true,
    ): WeaponModCompatibility => ({
      kind: "rule",
      slot: fields.slot ?? slot,
      weaponTypes: fields.weaponTypes ?? null,
      weaponIds: fields.weaponIds ? [...fields.weaponIds].sort() : null,
      anyOfTags: [
        ...new Set([...(fields.anyOfTags ?? []), ...(useWikiTags ? wikiAnyOf : [])]),
      ].sort(),
      excludedTags: [...new Set([...(fields.excludedTags ?? []), ...wikiExcluded])].sort(),
    });

    const group = WEAPON_MOD_GROUPS[target];
    if (raw.type === "Posture Mod") {
      compatibility = rule({ anyOfTags: [BEAST_CLAWS_TAG] }, false);
    } else if (clawTag) {
      compatibility = rule({ anyOfTags: [clawTag] }, false);
    } else if (category === "stance") {
      // The stance tag, or the class by name where the wiki's tags miss a weapon
      // (typos such as Galariak Prime's SCYTHE_STANCE, or a stance with no tag).
      // Companion weapons have no stance slot (beast claws take a posture instead).
      const ids = weapons
        .filter((w) => w.slot === "melee" && !w.companion)
        .filter(
          (w) =>
            wikiAnyOf.some((t) => w.compatibilityTags.includes(t)) ||
            sameClass(target, w.className),
        )
        .map((w) => w.id);
      if (ids.length) compatibility = rule({ weaponIds: ids }, false);
    } else if (group && group.slot === slot) {
      compatibility = rule({
        weaponTypes: group.weaponTypes,
        anyOfTags: group.anyOfTags,
        excludedTags: group.excludedTags,
      });
    } else if (slot === "melee" && stanceTagByTarget.has(target)) {
      compatibility = rule({ anyOfTags: [stanceTagByTarget.get(target)!] });
    } else {
      const named = weaponsNamed(target, slot, weapons);
      if (named.length) {
        compatibility = rule({ slot: named[0]!.slot, weaponIds: named.map((w) => w.id) });
      }
    }

    if (
      compatibility.kind === "rule" &&
      compatibility.slot === "melee" &&
      !clawTag &&
      raw.type !== "Posture Mod" &&
      !compatibility.excludedTags.includes(BEAST_CLAWS_TAG)
    ) {
      compatibility.excludedTags = [...compatibility.excludedTags, BEAST_CLAWS_TAG].sort();
    }
    if (compatibility.kind === "unresolved") {
      log.warn(
        "UNRESOLVED_MOD_TARGET",
        `Weapon mod ${raw.name} (${id}): target "${target}" isn't a known group or weapon`,
      );
    }
    if (!wikiMod && weaponSourceVariantOf(raw.uniqueName) !== "pvp") {
      log.info("MOD_NOT_ON_WIKI", `Weapon mod ${raw.name} (${raw.uniqueName}) has no wiki tags`);
    }

    const rankDescriptions = raw.levelStats?.map((l) => l.stats.map(stripGameMarkup)) ?? null;
    if (rankDescriptions && raw.fusionLimit !== undefined) {
      if (rankDescriptions.length !== raw.fusionLimit + 1) {
        log.warn(
          "RANK_TEXT_MISMATCH",
          `Mod ${raw.name}: ${rankDescriptions.length} rank descriptions for max rank ${raw.fusionLimit}`,
        );
      }
    }

    return {
      id,
      name: raw.name,
      category,
      polarity: raw.polarity ?? "unknown",
      rarity: raw.rarity ?? "unknown",
      baseDrain: raw.baseDrain ?? 0,
      maxRank: raw.fusionLimit ?? 0,
      compatibility,
      incompatibleModIds: [],
      sourceVariant: weaponSourceVariantOf(raw.uniqueName),
      rankDescriptions,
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

  // Mods that can't be equipped together (Critical Delay and Point Strike), by name from the
  // wiki. Every copy with that name counts, in both directions.
  const idsByName = new Map<string, string[]>();
  const key = (name: string) => name.toLowerCase();
  for (const m of mods) idsByName.set(key(m.name), [...(idsByName.get(key(m.name)) ?? []), m.id]);
  const clashes = new Map<string, Set<string>>(mods.map((m) => [m.id, new Set<string>()]));
  mods.forEach((m, i) => {
    for (const listed of wikiEntries[i]?.Incompatible ?? []) {
      // Our Flawed copies keep the plain name ("Serration", marked beginner). Case differs
      // between the sources ("Bane Of Corpus", "Bane of Corpus").
      const ids = idsByName.get(key(listed.replace(/^Flawed /, "")));
      if (!ids) {
        log.info(
          "INCOMPATIBLE_NAME_UNKNOWN",
          `${m.name}: incompatible mod "${listed}" isn't a weapon mod`,
        );
        continue;
      }
      for (const id of ids) {
        if (id === m.id) continue;
        clashes.get(m.id)!.add(id);
        clashes.get(id)!.add(m.id);
      }
    }
  });
  for (const m of mods) m.incompatibleModIds = [...clashes.get(m.id)!].sort();
  return mods;
}
