import type {
  Arcane,
  ModularWeaponKind,
  WeaponArcane,
  WeaponSlot,
  WeaponType,
} from "@cephalon-forge/shared";
import type { IssueLog } from "../issues";
import type { RawArcane } from "../raw-schemas";
import { slugify, stripGameMarkup } from "../text";

const WARFRAME_ARCANE_TYPE = "Warframe Arcane";
/**
 * The source's generic type. These entries (e.g. Arcane Liquid) have no release
 * info and don't appear on the wiki's arcane list, so we treat them as unreleased.
 */
const GENERIC_ARCANE_TYPE = "Arcane";

const REVIVE_LINE = "+1 Arcane Revive";

/**
 * Cleans one rank's text. From rank 3 the source lists the extra revive both as
 * its own entry and at the end of the main effect; keep only the former.
 */
function rankText(stats: string[]): string[] {
  const lines = stats.map(stripGameMarkup).filter(Boolean);
  if (!lines.includes(REVIVE_LINE)) return lines;
  return lines.map((l) =>
    l !== REVIVE_LINE && l.endsWith(REVIVE_LINE) ? l.slice(0, -REVIVE_LINE.length).trim() : l,
  );
}

export function normalizeArcanes(
  raws: RawArcane[],
  dataset: string,
  log: IssueLog,
): { arcanes: Arcane[]; excluded: { name: string; reason: string }[] } {
  const arcanes: Arcane[] = [];
  const excluded: { name: string; reason: string }[] = [];

  for (const raw of raws) {
    if (raw.type === GENERIC_ARCANE_TYPE) {
      excluded.push({ name: raw.name, reason: "arcane with no equipment type (unreleased)" });
      continue;
    }
    if (raw.type !== WARFRAME_ARCANE_TYPE) continue;
    if (raw.excludeFromCodex) {
      excluded.push({ name: raw.name, reason: `hidden arcane helper (${raw.uniqueName})` });
      continue;
    }
    if (!raw.levelStats?.length) {
      log.error("MISSING_FIELD", `Arcane ${raw.name}: levelStats missing`);
      continue;
    }
    if (!raw.rarity) log.error("MISSING_FIELD", `Arcane ${raw.name}: rarity missing`);

    // Two visible arcanes sharing a name would surface as DUPLICATE_ID in checkCatalog.
    arcanes.push({
      id: slugify(raw.name),
      name: raw.name,
      rarity: raw.rarity ?? "unknown",
      maxRank: raw.levelStats.length - 1,
      rankDescriptions: raw.levelStats.map((l) => rankText(l.stats)),
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return { arcanes, excluded };
}

const WEAPON_ARCANE_TYPES: Record<
  string,
  { slot: WeaponSlot; weaponTypes: WeaponType[] | null; modular?: ModularWeaponKind }
> = {
  "Primary Arcane": { slot: "primary", weaponTypes: null },
  "Bow Arcane": { slot: "primary", weaponTypes: ["bow"] },
  "Shotgun Arcane": { slot: "primary", weaponTypes: ["shotgun"] },
  "Secondary Arcane": { slot: "secondary", weaponTypes: null },
  "Melee Arcane": { slot: "melee", weaponTypes: null },
  // Gilded Kitguns and Zaws only, in an arcane slot of their own (Kitgun and Zaw pages). A
  // Kitgun arcane fits primary and secondary Kitguns alike: `modular` decides, not the slot.
  "Kitgun Arcane": { slot: "secondary", weaponTypes: null, modular: "kitgun" },
  "Zaw Arcane": { slot: "melee", weaponTypes: null, modular: "zaw" },
};

/** Primary, secondary, melee, Kitgun and Zaw arcanes. Operator and Amp arcanes come later. */
export function normalizeWeaponArcanes(
  raws: RawArcane[],
  dataset: string,
  log: IssueLog,
): { arcanes: WeaponArcane[]; excluded: { name: string; reason: string }[] } {
  const arcanes: WeaponArcane[] = [];
  const excluded: { name: string; reason: string }[] = [];
  for (const raw of raws) {
    const sourceKind = raw.type ? WEAPON_ARCANE_TYPES[raw.type] : undefined;
    if (!sourceKind) continue;
    // The name wins over the source's type: Shotgun Chipflip is listed as a Primary Arcane
    // but only fits shotguns in game.
    const kind = /^Shotgun /.test(raw.name)
      ? WEAPON_ARCANE_TYPES["Shotgun Arcane"]!
      : /^Bow /.test(raw.name)
        ? WEAPON_ARCANE_TYPES["Bow Arcane"]!
        : sourceKind;
    if (kind !== sourceKind) {
      log.info(
        "ARCANE_TYPE_FROM_NAME",
        `${raw.name}: listed as ${raw.type}, fits ${kind.weaponTypes} only`,
      );
    }
    if (raw.excludeFromCodex) {
      excluded.push({ name: raw.name, reason: `hidden arcane helper (${raw.uniqueName})` });
      continue;
    }
    if (!raw.levelStats?.length) {
      log.error("MISSING_FIELD", `Arcane ${raw.name}: levelStats missing`);
      continue;
    }
    if (!raw.rarity) log.error("MISSING_FIELD", `Arcane ${raw.name}: rarity missing`);
    arcanes.push({
      id: slugify(raw.name),
      name: raw.name,
      slot: kind.slot,
      weaponTypes: kind.weaponTypes,
      ...(kind.modular ? { modular: kind.modular } : {}),
      rarity: raw.rarity ?? "unknown",
      maxRank: raw.levelStats.length - 1,
      rankDescriptions: raw.levelStats.map((l) => rankText(l.stats)),
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return { arcanes, excluded };
}
