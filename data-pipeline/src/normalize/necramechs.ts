import type { Necramech } from "@cephalon-forge/shared";
import type { IssueLog } from "../issues";
import type { RawWarframe } from "../raw-schemas";
import { slugify, stripGameMarkup } from "../text";
import { clean } from "./weapons";

/** Necramechs sit in Warframes.json with this product category. */
export const NECRAMECH_CATEGORY = "MechSuits";

/**
 * What every Necramech gains from rank 0 to its max rank. Written by hand from Update 34's
 * notes on the Necramech page, which list both Necramechs' "Base Rank" and "Max Rank" values:
 * health +1000, shields +200 and energy +50, armor unchanged
 * (https://wiki.warframe.com/w/Necramech, read 2026-12-21). The source has only rank 0.
 */
export const NECRAMECH_RANK_GAIN = { health: 1000, shield: 200, energy: 50 } as const;

/** Necramechs reach rank 40 after 5 Forma; ranks past 30 add only mod capacity. */
export const NECRAMECH_MAX_RANK = 40;

export function normalizeNecramechs(
  raws: RawWarframe[],
  dataset: string,
  log: IssueLog,
): Necramech[] {
  const necramechs: Necramech[] = [];
  for (const raw of raws) {
    if (raw.productCategory !== NECRAMECH_CATEGORY) continue;
    if (!raw.abilities.length) {
      log.error("MISSING_FIELD", `Necramech ${raw.name}: no abilities`);
      continue;
    }
    if (raw.sprintSpeed === undefined) {
      log.error("MISSING_FIELD", `Necramech ${raw.name}: no sprint speed`);
      continue;
    }
    necramechs.push({
      id: slugify(raw.name),
      name: raw.name,
      description: stripGameMarkup(raw.description ?? ""),
      masteryRequirement: raw.masteryReq ?? 0,
      maxRank: NECRAMECH_MAX_RANK,
      baseStats: {
        health: clean(raw.health),
        shield: clean(raw.shield),
        armor: clean(raw.armor),
        energy: clean(raw.power),
        sprintSpeed: clean(raw.sprintSpeed),
      },
      rank30Stats: {
        health: clean(raw.health + NECRAMECH_RANK_GAIN.health),
        shield: clean(raw.shield + NECRAMECH_RANK_GAIN.shield),
        energy: clean(raw.power + NECRAMECH_RANK_GAIN.energy),
      },
      polarities: raw.polarities ?? [],
      abilities: raw.abilities.map((a) => ({
        id: slugify(a.name),
        name: a.name,
        description: stripGameMarkup(a.description ?? ""),
      })),
      isPrime: raw.isPrime,
      vaulted: raw.vaulted ?? null,
      releaseDate: raw.releaseDate ?? null,
      introducedIn: raw.introduced?.name ?? null,
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return necramechs;
}
