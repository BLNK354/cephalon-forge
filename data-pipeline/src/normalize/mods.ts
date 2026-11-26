import type { Mod, ModCompatibility, Warframe } from "@cephalon-forge/shared";
import type { IssueLog } from "../issues";
import type { RawMod } from "../raw-schemas";
import { slugify, stripGameMarkup, uniqueNameTail } from "../text";

const WARFRAME_MOD_TYPE = "Warframe Mod";

type SourceVariant = Mod["sourceVariant"];

/** Derives the variant from the source path. Anything unrecognised is "other", never guessed. */
export function sourceVariantOf(uniqueName: string): SourceVariant {
  if (/\/PvPMods\/|PvPAugment/.test(uniqueName)) return "pvp";
  if (/\/Beginner\//.test(uniqueName)) return "beginner";
  if (/\/Intermediate\//.test(uniqueName)) return "intermediate";
  if (/\/Expert\//.test(uniqueName)) return "expert";
  if (
    /^\/Lotus\/Upgrades\/Mods\/(Warframe|Aura|Sets)\//.test(uniqueName) ||
    /^\/Lotus\/Powersuits\/.+AugmentCard$/.test(uniqueName)
  ) {
    return "standard";
  }
  return "other";
}

function compatibilityOf(compatName: string | undefined, warframes: Warframe[]): ModCompatibility {
  if (compatName === "WARFRAME") return { kind: "any-warframe" };
  if (compatName === "AURA") return { kind: "aura" };
  if (!compatName) return { kind: "unresolved", sourceTarget: "" };

  // A family name ("Frost") covers every variant (Frost, Frost Prime). A full
  // variant name ("Excalibur Umbra") covers only that Warframe.
  const family = warframes.filter((w) => w.familyName === compatName);
  if (family.length) return { kind: "warframe-specific", warframeIds: family.map((w) => w.id) };

  const exact = warframes.filter((w) => w.name === compatName);
  if (exact.length) return { kind: "warframe-specific", warframeIds: exact.map((w) => w.id) };

  return { kind: "unresolved", sourceTarget: compatName };
}

export function normalizeMods(
  raws: RawMod[],
  warframes: Warframe[],
  dataset: string,
  log: IssueLog,
): Mod[] {
  const warframeMods = raws.filter((m) => m.type === WARFRAME_MOD_TYPE);

  // Id = slug of the name. Only when several mods share a name do the
  // non-standard copies get a variant suffix ("flow-beginner"); any clash
  // left after that gets the uniqueName tail.
  const countBy = (ids: string[]) => {
    const m = new Map<string, number>();
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  };
  const nameCounts = countBy(warframeMods.map((m) => slugify(m.name)));
  const baseIds = warframeMods.map((m) => {
    const slug = slugify(m.name);
    const variant = sourceVariantOf(m.uniqueName);
    return nameCounts.get(slug)! > 1 && variant !== "standard" ? `${slug}-${variant}` : slug;
  });
  const counts = countBy(baseIds);

  const mods: Mod[] = [];
  warframeMods.forEach((raw, index) => {
    const base = baseIds[index]!;
    const id = counts.get(base)! > 1 ? `${base}-${uniqueNameTail(raw.uniqueName)}` : base;

    for (const field of ["polarity", "rarity", "baseDrain", "fusionLimit"] as const) {
      if (raw[field] === undefined) log.error("MISSING_FIELD", `Mod ${raw.name}: ${field} missing`);
    }

    const compatibility = compatibilityOf(raw.compatName, warframes);
    if (compatibility.kind === "unresolved") {
      log.warn(
        "UNRESOLVED_MOD_TARGET",
        `Mod ${raw.name} (${id}): compat target "${raw.compatName}" is not a catalog Warframe`,
      );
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

    mods.push({
      id,
      name: raw.name,
      polarity: raw.polarity ?? "unknown",
      rarity: raw.rarity ?? "unknown",
      baseDrain: raw.baseDrain ?? 0,
      maxRank: raw.fusionLimit ?? 0,
      compatibility,
      sourceVariant: sourceVariantOf(raw.uniqueName),
      rankDescriptions,
      sourceFlags: {
        isExilus: raw.isExilus ?? false,
        isUtility: raw.isUtility ?? false,
        isAugment: raw.isAugment ?? false,
        excludeFromCodex: raw.excludeFromCodex ?? false,
      },
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  });

  const augmentCount = mods.filter((m) => m.sourceFlags.isAugment).length;
  if (augmentCount === mods.length) {
    log.warn(
      "UNRELIABLE_FLAG",
      `isAugment is true on all ${mods.length} Warframe mods (including generic ones like Intensify); not used`,
    );
  }

  return mods;
}
