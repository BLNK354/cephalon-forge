/**
 * MOA and Hound parts. The source lists the parts (Pets.json, type "Pet Resource" and the
 * Models) but none of their stats, so these are written by hand from the Warframe Wiki:
 *
 * - https://wiki.warframe.com/w/MOA_(Companion) rev 2822726 (2026-11-02)
 * - https://wiki.warframe.com/w/Hound_(Companion) rev 2833726 (2026-12-17)
 *
 * read 2026-12-19. Bonuses are as built; gilding doubles them. The MOA page's crafting
 * tables give the gilded values (exactly twice its gallery's), and its stat ranges
 * (Health 367 to 473, Shields 315 to 438, Armor 350 to 438) match a gilded MOA. The Hound
 * page says so outright for Brackets. A Hound Core sets base stats and isn't doubled.
 *
 * `checks.ts` fails the build when a part in the source has no entry here, or an entry here
 * has no part in the source.
 */
import type { CompanionPartKind, ModularCompanion, Polarity } from "@cephalon-forge/shared";

export interface AuthoredPart {
  name: string;
  modular: ModularCompanion;
  part: CompanionPartKind;
  /** Percent as built, as fractions. */
  statBonus: { health: number; shield: number; armor: number };
  baseStats?: { health: number; shield: number; armor: number };
  polarity?: Polarity;
  /** The precept the part comes with, by name. */
  precept?: string;
  wikiPage: string;
}

const MOA_PAGE = "MOA_(Companion)";
const HOUND_PAGE = "Hound_(Companion)";
const none = { health: 0, shield: 0, armor: 0 };
const moa = (
  name: string,
  part: CompanionPartKind,
  health: number,
  shield: number,
  armor: number,
  polarity?: Polarity,
): AuthoredPart => ({
  name,
  modular: "moa",
  part,
  statBonus: { health, shield, armor },
  ...(polarity ? { polarity } : {}),
  wikiPage: MOA_PAGE,
});

export const COMPANION_PARTS: readonly AuthoredPart[] = [
  // MOA Cores: "modifies the base stats of the MOA".
  moa("Drex Core", "core", 0.05, 0.075, 0.025),
  moa("Krisys Core", "core", 0.05, 0.025, 0.075),
  moa("Alcrom Core", "core", 0.05, 0.05, 0.05),
  moa("Lehan Core", "core", 0.075, 0, 0.075),
  // MOA Gyros.
  moa("Trux Gyro", "gyro", 0.025, -0.025, 0.05),
  moa("Harpen Gyro", "gyro", 0.025, 0.05, -0.025),
  moa("Aegron Gyro", "gyro", -0.025, 0.025, 0.05),
  moa("Hextra Gyro", "gyro", 0.05, 0.025, -0.025),
  moa("Munit Gyro", "gyro", 0.05, -0.025, 0.025),
  moa("Atheca Gyro", "gyro", 0.1, -0.025, -0.025),
  moa("Phazor Gyro", "gyro", -0.025, 0.05, 0.025),
  moa("Tyli Gyro", "gyro", 0.05, -0.05, 0.05),
  // MOA Brackets: four Penjaga slots, and one more polarity on all but Drimper.
  moa("Drimper Bracket", "bracket", 0, 0, 0),
  moa("Tian Bracket", "bracket", 0, 0, 0, "vazarin"),
  moa("Jonsin Bracket", "bracket", 0, 0, 0, "madurai"),
  moa("Gauth Bracket", "bracket", 0, 0, 0, "naramon"),
  moa("Hona Bracket", "bracket", 0, 0, 0, "naramon"),

  // Hound Cores set the base stats.
  {
    name: "Adlet Core",
    modular: "hound",
    part: "core",
    statBonus: none,
    baseStats: { health: 350, shield: 450, armor: 350 },
    wikiPage: HOUND_PAGE,
  },
  {
    name: "Garmr Core",
    modular: "hound",
    part: "core",
    statBonus: none,
    baseStats: { health: 350, shield: 350, armor: 450 },
    wikiPage: HOUND_PAGE,
  },
  {
    name: "Raiju Core",
    modular: "hound",
    part: "core",
    statBonus: none,
    baseStats: { health: 450, shield: 350, armor: 350 },
    wikiPage: HOUND_PAGE,
  },
  // Hound Brackets: a bonus and a precept.
  {
    name: "Cela Bracket",
    modular: "hound",
    part: "bracket",
    statBonus: { health: 0.1, shield: 0.15, armor: -0.05 },
    precept: "Reflex Denial",
    wikiPage: HOUND_PAGE,
  },
  {
    name: "Urga Bracket",
    modular: "hound",
    part: "bracket",
    statBonus: { health: 0.15, shield: -0.05, armor: 0.1 },
    precept: "Diversified Denial",
    wikiPage: HOUND_PAGE,
  },
  {
    name: "Zubb Bracket",
    modular: "hound",
    part: "bracket",
    statBonus: { health: -0.05, shield: 0.1, armor: 0.15 },
    precept: "Evasive Denial",
    wikiPage: HOUND_PAGE,
  },
  // Hound Stabilizers: one polarity besides the four Penjaga, and a precept.
  {
    name: "Frak Stabilizer",
    modular: "hound",
    part: "stabilizer",
    statBonus: none,
    polarity: "vazarin",
    precept: "Focused Prospectus",
    wikiPage: HOUND_PAGE,
  },
  {
    name: "Hinta Stabilizer",
    modular: "hound",
    part: "stabilizer",
    statBonus: none,
    polarity: "madurai",
    precept: "Synergized Prospectus",
    wikiPage: HOUND_PAGE,
  },
  {
    name: "Wanz Stabilizer",
    modular: "hound",
    part: "stabilizer",
    statBonus: none,
    polarity: "naramon",
    precept: "Aerial Prospectus",
    wikiPage: HOUND_PAGE,
  },
];

/** A MOA's base health, shield and armour, which its Core and Gyro change (MOA page). */
export const MOA_BASE_STATS = { health: 350, shield: 350, armor: 350 };
/** Before a Core is chosen; every Hound Core raises one of these to 450 (Hound page). */
export const HOUND_BASE_STATS = { health: 350, shield: 350, armor: 350 };
/** MOAs and Hounds start with four Penjaga polarities (both pages). */
export const MODULAR_BASE_POLARITIES: Polarity[] = ["penjaga", "penjaga", "penjaga", "penjaga"];

/** The weapon each Hound Model comes with (Hound page). Any Hound can carry any of them. */
export const HOUND_MODEL_WEAPONS: Record<string, string> = {
  "Bhaira Hound": "Lacerten",
  "Dorma Hound": "Batoten",
  "Hec Hound": "Akaten",
};

/**
 * Precepts that limit each other, by name. "Any given MOA companion may only equip up to 2
 * MOA-specific Precept mods"; "each Hound can only equip one Audit, one Denial, and one
 * Prospectus Precept" (the two pages above).
 */
export const EXCLUSIVE_PRECEPTS: Record<string, string> = {
  "Whiplash Mine": "moa-precept",
  "Anti-Grav Grenade": "moa-precept",
  "Stasis Field": "moa-precept",
  "Shockwave Actuators": "moa-precept",
  "Tractor Beam": "moa-precept",
  "Security Override": "moa-precept",
  "Blast Shield": "moa-precept",
  "Hard Engage": "moa-precept",
  "Null Audit": "hound-audit",
  "Repo Audit": "hound-audit",
  "Equilibrium Audit": "hound-audit",
  "Reflex Denial": "hound-denial",
  "Diversified Denial": "hound-denial",
  "Evasive Denial": "hound-denial",
  "Focused Prospectus": "hound-prospectus",
  "Synergized Prospectus": "hound-prospectus",
  "Aerial Prospectus": "hound-prospectus",
};

export const wikiUrlFor = (page: string) => `https://wiki.warframe.com/w/${page}`;
