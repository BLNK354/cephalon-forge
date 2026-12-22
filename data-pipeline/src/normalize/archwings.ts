import type { Archwing, ArchwingMod, ArchwingModCompatibility } from "@cephalon-forge/shared";
import type { IssueLog } from "../issues";
import type { RawArchwing, RawMod } from "../raw-schemas";
import { slugify, stripGameMarkup, uniqueNameTail } from "../text";
import { clean } from "./weapons";
import { weaponSourceVariantOf } from "./weapon-mods";

const ARCHWING_MOD_TYPE = "Archwing Mod";
/** The source's target for mods that fit every Archwing. Augments name their Archwing. */
const ANY_ARCHWING = "Archwing";

/**
 * What every Archwing gains from rank 0 to 30. Written by hand from Update 34's notes on the
 * Archwing page, which list each of the five Archwings' base and "Max Rank" values: health
 * +250, shields +200 and energy +50 for all of them, armor unchanged
 * (https://wiki.warframe.com/w/Archwing, read 2026-12-21). The source has only rank 0.
 */
export const ARCHWING_RANK_GAIN = { health: 250, shield: 200, energy: 50 } as const;

export function normalizeArchwings(
  raws: RawArchwing[],
  dataset: string,
  log: IssueLog,
): Archwing[] {
  const archwings: Archwing[] = [];
  for (const raw of raws) {
    if (!raw.abilities.length) {
      log.error("MISSING_FIELD", `Archwing ${raw.name}: no abilities`);
      continue;
    }
    archwings.push({
      id: slugify(raw.name),
      name: raw.name,
      description: stripGameMarkup(raw.description ?? ""),
      masteryRequirement: raw.masteryReq ?? 0,
      maxRank: 30,
      baseStats: {
        health: clean(raw.health),
        shield: clean(raw.shield),
        armor: clean(raw.armor),
        energy: clean(raw.power),
        sprintSpeed: clean(raw.sprintSpeed),
      },
      rank30Stats: {
        health: clean(raw.health + ARCHWING_RANK_GAIN.health),
        shield: clean(raw.shield + ARCHWING_RANK_GAIN.shield),
        energy: clean(raw.power + ARCHWING_RANK_GAIN.energy),
      },
      polarities: raw.polarities ?? [],
      abilities: raw.abilities.map((a) => ({
        id: slugify(a.name),
        name: a.name,
        description: stripGameMarkup(a.description ?? ""),
      })),
      isPrime: raw.isPrime ?? false,
      vaulted: raw.vaulted ?? null,
      releaseDate: raw.releaseDate ?? null,
      introducedIn: raw.introduced?.name ?? null,
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return archwings;
}

/** "Odonata" names Odonata and Odonata Prime, as augments do. */
const familyOf = (name: string) => name.replace(/ Prime$/, "");

/** Mods for a vehicle kind: Archwings, Necramechs (`NECRAMECH_MODS`) or K-Drives. */
export interface VehicleModSource {
  /** The source's mod type ("Archwing Mod"). */
  modType: string;
  /** The source's target for mods that fit every one ("Archwing"). */
  anyTarget: string;
  /** For messages ("Archwing"). */
  label: string;
}

const ARCHWING_MODS: VehicleModSource = {
  modType: ARCHWING_MOD_TYPE,
  anyTarget: ANY_ARCHWING,
  label: "Archwing",
};

export const NECRAMECH_MODS: VehicleModSource = {
  modType: "Necramech Mod",
  anyTarget: "Necramech",
  label: "Necramech",
};

export function normalizeArchwingMods(
  raws: RawMod[],
  archwings: Pick<Archwing, "id" | "name">[],
  dataset: string,
  log: IssueLog,
  kind: VehicleModSource = ARCHWING_MODS,
): ArchwingMod[] {
  const list = raws.filter((m) => m.type === kind.modType);
  const counts = new Map<string, number>();
  for (const m of list) counts.set(slugify(m.name), (counts.get(slugify(m.name)) ?? 0) + 1);

  return list.map((raw): ArchwingMod => {
    const slug = slugify(raw.name);
    const id = counts.get(slug)! > 1 ? `${slug}-${uniqueNameTail(raw.uniqueName)}` : slug;
    for (const field of ["polarity", "rarity", "baseDrain", "fusionLimit"] as const) {
      if (raw[field] === undefined) log.error("MISSING_FIELD", `Mod ${raw.name}: ${field} missing`);
    }
    // The source writes augment targets with a leading space (" Odonata").
    const target = (raw.compatName ?? "").trim();
    let compatibility: ArchwingModCompatibility = { kind: "unresolved", sourceTarget: target };
    if (target === kind.anyTarget) {
      compatibility = { kind: "rule", archwingIds: null };
    } else {
      const named = archwings.filter((a) => familyOf(a.name) === familyOf(target));
      if (named.length) {
        compatibility = { kind: "rule", archwingIds: named.map((a) => a.id).sort() };
      }
    }
    if (compatibility.kind === "unresolved") {
      log.warn(
        "UNRESOLVED_MOD_TARGET",
        `${kind.label} mod ${raw.name} (${id}): target "${target}" isn't a ${kind.label}`,
      );
    }
    const rankDescriptions = raw.levelStats?.map((l) => l.stats.map(stripGameMarkup)) ?? null;
    return {
      id,
      name: raw.name,
      polarity: raw.polarity ?? "unknown",
      rarity: raw.rarity ?? "unknown",
      baseDrain: raw.baseDrain ?? 0,
      maxRank: raw.fusionLimit ?? 0,
      compatibility,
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
}
