import type { KDrive, KDrivePart, KDrivePartKind } from "@cephalon-forge/shared";
import type { IssueLog } from "../issues";
import type { RawMiscItem } from "../raw-schemas";
import { slugify } from "../text";
import type { VehicleModSource } from "./archwings";

/** K-Drive parts sit in Misc.json with this type. */
export const KDRIVE_COMPONENT = "K-Drive Component";

/**
 * Every K-Drive's stats. Written by hand from the wiki's K-Drive page (rev 2820825, read
 * 2026-12-22), whose notes give "base stats of 21.00 Boost Speed, 0.00 Double Jump Height, 1.50
 * Jump Charge Time, 2.50 Jump Height, and 18.00 Speed" and say the parts "are purely cosmetic".
 * Module:Vehicles/data (rev 2655569) gives the same speed (18) and boost (21). Double jump height
 * is 0, so Poppin' Vert's bonus can't be shown as a number and isn't a stat here.
 */
export const KDRIVE_BASE_STATS: KDrive["baseStats"] = {
  speed: 18,
  boostSpeed: 21,
  jumpHeight: 2.5,
  jumpChargeTime: 1.5,
};

/** K-Drives level to 30 like Warframes (the same page). */
export const KDRIVE_MAX_RANK = 30;

export const KDRIVE_MODS: VehicleModSource = {
  modType: "K-Drive Mod",
  anyTarget: "K-Drive",
  label: "K-Drive",
};

/** The last word of a part's internal name says which part it is. */
const PART_BY_SUFFIX: Record<string, KDrivePartKind> = {
  Deck: "board",
  Front: "nose",
  Engine: "reactor",
  Jet: "jet",
};

const wikiUrl = (name: string) => `https://wiki.warframe.com/w/${name.replace(/ /g, "_")}`;

/** One K-Drive per board, and the noses, reactors and jets that go on any of them. */
export function normalizeKDrives(
  raws: RawMiscItem[],
  dataset: string,
  log: IssueLog,
): { kdrives: KDrive[]; parts: KDrivePart[] } {
  const kdrives: KDrive[] = [];
  const parts: KDrivePart[] = [];
  for (const raw of raws) {
    if (raw.type !== KDRIVE_COMPONENT) continue;
    const suffix = Object.keys(PART_BY_SUFFIX).find((s) => raw.uniqueName.endsWith(s));
    if (!suffix) {
      log.error(
        "UNKNOWN_PART",
        `K-Drive part ${raw.name}: can't tell which part ${raw.uniqueName} is`,
      );
      continue;
    }
    const part = PART_BY_SUFFIX[suffix]!;
    const source = { dataset, uniqueName: raw.uniqueName };
    if (part === "board") {
      kdrives.push({
        id: slugify(raw.name),
        name: raw.name,
        description: raw.description ?? "",
        masteryRequirement: raw.masteryReq ?? 0,
        maxRank: KDRIVE_MAX_RANK,
        baseStats: { ...KDRIVE_BASE_STATS },
        polarities: [],
        wikiUrl: wikiUrl(raw.name),
        source,
      });
    } else {
      parts.push({
        id: slugify(raw.name),
        name: raw.name,
        part,
        description: raw.description ?? "",
        wikiUrl: wikiUrl(raw.name),
        source,
      });
    }
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return { kdrives: kdrives.sort(byName), parts: parts.sort(byName) };
}
