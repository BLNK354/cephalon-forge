/**
 * What the source's generic companion mod targets (`compatName`) mean, as DE's companion
 * tags. Written by hand from the Warframe Wiki's companion pages
 * (https://wiki.warframe.com/w/Companions and https://wiki.warframe.com/w/Mods, read
 * 2026-12-18). Each companion's own tags come from the wiki's companion table
 * (Module:Companions/data): Kavats have KAVAT_MOD, sentinels SENTINEL_MOD and so on.
 *
 * Targets not listed here name one companion ("Smeeta Kavat") or a sentinel and its
 * Prime and Prisma versions ("Helios"), and are matched by name.
 */
const BEASTS = ["KAVAT_MOD", "KUBROW_MOD", "HELMINTH_MOD", "PREDASITE_MOD", "VULPAPHYLA_MOD"];
const ROBOTIC = ["SENTINEL_MOD", "MOA_MOD", "ZANUKA_MOD"];

export const COMPANION_MOD_GROUPS: Record<string, string[]> = {
  /** Every companion. A mod the wiki gives tags (the Link mods: not sentinels) uses those. */
  COMPANION: [],
  BEAST: BEASTS,
  /** Sentinels, MOAs and Hounds. */
  ROBOTIC,
  Sentinel: ["SENTINEL_MOD"],
  Kavat: ["KAVAT_MOD"],
  Kubrow: ["KUBROW_MOD"],
  PREDASITE: ["PREDASITE_MOD"],
  VULPAPHYLA: ["VULPAPHYLA_MOD"],
  Moa: ["MOA_MOD"],
  Hound: ["ZANUKA_MOD"],
};

/** Companion types we build in this release. Hounds and MOAs arrive with their parts. */
export const LATER_COMPANION_TARGETS = new Set(["Moa", "Hound"]);
