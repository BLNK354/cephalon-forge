import type { Arcane } from "@cephalon-forge/shared";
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
