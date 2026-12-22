/**
 * Kitgun and Zaw parts. The source has the Zaw Strikes (Melee.json, type "Zaw Component") but
 * none of the Kitgun parts and no part stats, so these are written by hand from the Warframe
 * Wiki's data modules, read 2026-12-22:
 *
 * - Module:Modular/data rev 2826491 (2026-12-02): each Chamber's damage and fire rate per grip,
 *   beam range per grip, magazine sizes, critical and status stats; loaders, Zaw grips, links
 *   and Strikes, and the two-handed damage factor (a Strike's `Multi.TwoHanded.Base`, the same
 *   factors the Zaw page's "Final Stats" table lists).
 * - Module:Weapons/data/modular rev 2821326 (2026-10-24): each Kitgun's class, compatibility
 *   tags, Exilus polarity, trigger and Riven disposition.
 * - https://wiki.warframe.com/w/Zaw rev 2821328: each Strike's one-handed and two-handed class,
 *   stance polarity and range, and the rule that a Zaw's stats add its Strike, Grip and Link.
 * - https://wiki.warframe.com/w/Kitgun rev 2821327: a beam Chamber's grip sets its damage and
 *   range, not its fire rate. The wiki's generated build table (Module:Modular/data/kitgun
 *   rev 2787290) gives Gaze and Vermisplicer 12 fire rate with every grip, so that is used
 *   here instead of Module:Modular/data's per-grip beam numbers (a copy of their range).
 *
 * Zero damage entries (Rattleguts with Gibber deals no Impact) are left out.
 */
import type { KitgunMagazineTier, Polarity, WeaponSlot } from "@cephalon-forge/shared";

type DamageTable = Record<string, number>;
type MagazineSizes = Record<KitgunMagazineTier, number>;

export interface AuthoredChamber {
  name: string;
  slot: Extract<WeaponSlot, "primary" | "secondary">;
  /** The wiki's class: Pistol, Rifle, Shotgun or Launcher. */
  className: string;
  trigger: string;
  shotType: string;
  compatibilityTags: string[];
  exilusPolarity: Polarity;
  /** The wiki's Riven disposition multiplier (0.5 to 1.55). */
  disposition: number;
  multishot: number;
  criticalChance: number;
  criticalMultiplier: number;
  statusChance: number;
  /** Damage per grip name. */
  damage: Record<string, DamageTable>;
  /** Fire rate per grip name, or one fire rate for every grip (beams). */
  fireRate: Record<string, number> | number;
  /** Beam range per grip name, in metres. */
  range?: Record<string, number>;
  magazine: MagazineSizes;
  internalName: string;
  introduced: string;
}

/** Magazine sizes in tier order: lowest, low, med, high, highest, super, mega, giga. */
const magazine = (...sizes: number[]): MagazineSizes => {
  const [lowest, low, med, high, highest, superHighest, megaHighest, gigaHighest] = sizes as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return {
    lowest,
    low,
    med,
    high,
    highest,
    "super-highest": superHighest,
    "mega-highest": megaHighest,
    "giga-highest": gigaHighest,
  };
};

const SHOTGUN_MAGAZINE = magazine(5, 7, 9, 11, 13, 17, 23, 39);
const BEAM_MAGAZINE = magazine(23, 31, 37, 43, 51, 49, 85, 113);
const RATTLEGUTS_MAGAZINE = magazine(29, 45, 57, 64, 83, 75, 111, 153);
const TOMBFINGER_MAGAZINE = magazine(9, 15, 19, 23, 29, 31, 35, 49);

const SU = "/Lotus/Weapons/SolarisUnited/Secondary/SUModularSecondarySet1/Barrel/";
const INF = "/Lotus/Weapons/Infested/Pistols/InfKitGun/Barrels/";
const SECONDARY_FIRE_RATE = {
  Gibber: 3.17,
  Haymaker: 1.17,
  Lovetap: 1.5,
  Ramble: 2.5,
  Ulnaris: 1.83,
};
const PRIMARY_FIRE_RATE = {
  Brash: 5.67,
  Palmaris: 5.17,
  Shrewd: 4.67,
  Steadyslam: 3.33,
  Tremor: 3,
};
/** Beams: Module:Modular/data/kitgun rev 2787290 (see above). */
const BEAM_FIRE_RATE = 12;
const MODULAR_TAGS = ["MODULAR_GUN", "SEMI_AUTO"];

export const KITGUN_CHAMBERS: AuthoredChamber[] = [
  {
    name: "Catchmoon",
    slot: "secondary",
    className: "Pistol",
    trigger: "Semi-Auto",
    shotType: "Projectile",
    compatibilityTags: MODULAR_TAGS,
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.21,
    criticalMultiplier: 2,
    statusChance: 0.21,
    damage: {
      Gibber: { Heat: 119, Impact: 41 },
      Haymaker: { Heat: 269, Impact: 191 },
      Lovetap: { Heat: 218, Impact: 140 },
      Ramble: { Heat: 143, Impact: 65 },
      Ulnaris: { Heat: 184, Impact: 106 },
    },
    fireRate: SECONDARY_FIRE_RATE,
    magazine: SHOTGUN_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelAPart`,
    introduced: "24",
  },
  {
    name: "Gaze",
    slot: "secondary",
    className: "Pistol",
    trigger: "Held",
    shotType: "Hit-Scan",
    compatibilityTags: ["BEAM"],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.25,
    criticalMultiplier: 2,
    statusChance: 0.25,
    damage: {
      Gibber: { Puncture: 6, Radiation: 10 },
      Haymaker: { Puncture: 8, Radiation: 12 },
      Lovetap: { Puncture: 7.5, Radiation: 11.5 },
      Ramble: { Puncture: 6.5, Radiation: 10.5 },
      Ulnaris: { Puncture: 7, Radiation: 11 },
    },
    fireRate: BEAM_FIRE_RATE,
    range: { Gibber: 40, Haymaker: 21, Lovetap: 24, Ramble: 37, Ulnaris: 30 },
    magazine: BEAM_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelDPart`,
    introduced: "24",
  },
  {
    name: "Rattleguts",
    slot: "secondary",
    className: "Pistol",
    trigger: "Auto",
    shotType: "Hit-Scan",
    compatibilityTags: [],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.19,
    criticalMultiplier: 2,
    statusChance: 0.19,
    damage: {
      Gibber: { Puncture: 7, Radiation: 10, Slash: 5 },
      Haymaker: { Impact: 11.5, Puncture: 19.5, Radiation: 22.5, Slash: 17.5 },
      Lovetap: { Impact: 6.75, Puncture: 14.75, Radiation: 17.75, Slash: 12.75 },
      Ramble: { Impact: 0.5, Puncture: 8.5, Radiation: 11.5, Slash: 6.5 },
      Ulnaris: { Impact: 3.5, Puncture: 11.5, Radiation: 14.5, Slash: 9.5 },
    },
    fireRate: { Gibber: 11, Haymaker: 3.67, Lovetap: 5.17, Ramble: 8.83, Ulnaris: 6.67 },
    magazine: RATTLEGUTS_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelCPart`,
    introduced: "24",
  },
  {
    name: "Sporelacer",
    slot: "secondary",
    className: "Pistol",
    trigger: "Semi-Auto",
    shotType: "Projectile",
    compatibilityTags: MODULAR_TAGS,
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.21,
    criticalMultiplier: 3,
    statusChance: 0.21,
    damage: {
      Gibber: { Toxin: 103 },
      Haymaker: { Impact: 261, Toxin: 403 },
      Lovetap: { Impact: 159, Toxin: 301 },
      Ramble: { Impact: 9, Toxin: 151 },
      Ulnaris: { Impact: 91, Toxin: 233 },
    },
    fireRate: SECONDARY_FIRE_RATE,
    magazine: SHOTGUN_MAGAZINE,
    internalName: `${INF}InfBarrelEgg/InfModularBarrelEggPart`,
    introduced: "29.5",
  },
  {
    name: "Tombfinger",
    slot: "secondary",
    className: "Pistol",
    trigger: "Semi-Auto",
    shotType: "Projectile",
    compatibilityTags: ["PROJECTILE", "AOE", ...MODULAR_TAGS],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.24,
    criticalMultiplier: 2,
    statusChance: 0.24,
    damage: {
      Gibber: { Impact: 8, Puncture: 1, Radiation: 27 },
      Haymaker: { Impact: 32, Puncture: 25, Radiation: 123 },
      Lovetap: { Impact: 24, Puncture: 17, Radiation: 91 },
      Ramble: { Impact: 12, Puncture: 5, Radiation: 43 },
      Ulnaris: { Impact: 18.67, Puncture: 11.67, Radiation: 69.67 },
    },
    fireRate: { Gibber: 4.5, Haymaker: 2.17, Lovetap: 2.5, Ramble: 3.67, Ulnaris: 2.83 },
    magazine: TOMBFINGER_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelBPart`,
    introduced: "24",
  },
  {
    name: "Vermisplicer",
    slot: "secondary",
    className: "Pistol",
    trigger: "Held",
    shotType: "Hit-Scan",
    compatibilityTags: ["BEAM"],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 5,
    criticalChance: 0.25,
    criticalMultiplier: 2,
    statusChance: 0.25,
    damage: {
      Gibber: { Impact: 1.5, Puncture: 3.5, Slash: 4.5, Toxin: 4.5 },
      Haymaker: { Impact: 2.5, Puncture: 4.5, Slash: 5.5, Toxin: 5.5 },
      Lovetap: { Impact: 2.25, Puncture: 4.25, Slash: 5.25, Toxin: 5.25 },
      Ramble: { Impact: 1.75, Puncture: 3.75, Slash: 4.75, Toxin: 4.75 },
      Ulnaris: { Impact: 2, Puncture: 4, Slash: 5, Toxin: 5 },
    },
    fireRate: BEAM_FIRE_RATE,
    range: { Gibber: 31, Haymaker: 12, Lovetap: 15, Ramble: 28, Ulnaris: 21 },
    magazine: BEAM_MAGAZINE,
    internalName: `${INF}InfBarrelBeam/InfModularBarrelBeamPart`,
    introduced: "29.5",
  },
  {
    name: "Catchmoon",
    slot: "primary",
    className: "Shotgun",
    trigger: "Auto",
    shotType: "Projectile",
    compatibilityTags: MODULAR_TAGS,
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.21,
    criticalMultiplier: 2,
    statusChance: 0.21,
    damage: {
      Brash: { Heat: 73, Impact: 37 },
      Palmaris: { Heat: 76, Impact: 40 },
      Shrewd: { Heat: 79, Impact: 43 },
      Steadyslam: { Heat: 105.5, Impact: 69.5 },
      Tremor: { Heat: 126, Impact: 90 },
    },
    fireRate: PRIMARY_FIRE_RATE,
    magazine: SHOTGUN_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelAPart`,
    introduced: "28",
  },
  {
    name: "Gaze",
    slot: "primary",
    className: "Rifle",
    trigger: "Held",
    shotType: "Hit-Scan",
    compatibilityTags: ["BEAM"],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.25,
    criticalMultiplier: 2,
    statusChance: 0.25,
    damage: {
      Brash: { Radiation: 29 },
      Palmaris: { Radiation: 30 },
      Shrewd: { Radiation: 31 },
      Steadyslam: { Radiation: 35 },
      Tremor: { Radiation: 37 },
    },
    fireRate: BEAM_FIRE_RATE,
    range: { Brash: 30, Palmaris: 28, Shrewd: 26, Steadyslam: 20, Tremor: 16 },
    magazine: BEAM_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelDPart`,
    introduced: "28",
  },
  {
    name: "Rattleguts",
    slot: "primary",
    className: "Rifle",
    trigger: "Auto",
    shotType: "Hit-Scan",
    compatibilityTags: [],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.19,
    criticalMultiplier: 2,
    statusChance: 0.19,
    damage: {
      Brash: { Impact: 1.5, Puncture: 4.5, Radiation: 8.5, Slash: 2.5 },
      Palmaris: { Impact: 1.7, Puncture: 4.8, Radiation: 8.9, Slash: 2.7 },
      Shrewd: { Impact: 1.8, Puncture: 4.8, Radiation: 8.8, Slash: 2.8 },
      Steadyslam: { Impact: 4.3, Puncture: 7.3, Radiation: 11.3, Slash: 5.3 },
      Tremor: { Impact: 6.5, Puncture: 9.5, Radiation: 13.5, Slash: 7.5 },
    },
    fireRate: { Brash: 17, Palmaris: 15.5, Shrewd: 14, Steadyslam: 10, Tremor: 9 },
    magazine: RATTLEGUTS_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelCPart`,
    introduced: "28",
  },
  {
    name: "Sporelacer",
    slot: "primary",
    className: "Shotgun",
    trigger: "Auto",
    shotType: "Projectile",
    compatibilityTags: MODULAR_TAGS,
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.21,
    criticalMultiplier: 2,
    statusChance: 0.21,
    damage: {
      Brash: { Impact: 21, Toxin: 69 },
      Palmaris: { Impact: 27, Toxin: 75 },
      Shrewd: { Impact: 33, Toxin: 81 },
      Steadyslam: { Impact: 86, Toxin: 134 },
      Tremor: { Impact: 127, Toxin: 175 },
    },
    fireRate: PRIMARY_FIRE_RATE,
    magazine: SHOTGUN_MAGAZINE,
    internalName: `${INF}InfBarrelEgg/InfModularBarrelEggPart`,
    introduced: "29.5",
  },
  {
    name: "Tombfinger",
    slot: "primary",
    className: "Launcher",
    trigger: "Charge",
    shotType: "Projectile",
    compatibilityTags: ["PROJECTILE", "AOE", ...MODULAR_TAGS],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.24,
    criticalMultiplier: 2,
    statusChance: 0.24,
    damage: {
      Brash: { Impact: 30, Radiation: 8 },
      Palmaris: { Impact: 32.5, Radiation: 10.5 },
      Shrewd: { Impact: 35, Radiation: 13 },
      Steadyslam: { Impact: 54.5, Radiation: 32.5 },
      Tremor: { Impact: 69, Radiation: 47 },
    },
    fireRate: { Brash: 3.77, Palmaris: 3.45, Shrewd: 3.13, Steadyslam: 2.32, Tremor: 2.13 },
    magazine: TOMBFINGER_MAGAZINE,
    internalName: `${SU}SUModularSecondaryBarrelBPart`,
    introduced: "28",
  },
  {
    name: "Vermisplicer",
    slot: "primary",
    className: "Rifle",
    trigger: "Held",
    shotType: "Hit-Scan",
    compatibilityTags: ["BEAM"],
    exilusPolarity: "madurai",
    disposition: 1.2,
    multishot: 1,
    criticalChance: 0.25,
    criticalMultiplier: 2,
    statusChance: 0.25,
    damage: {
      Brash: { Impact: 5, Puncture: 6, Slash: 10, Toxin: 12 },
      Palmaris: { Impact: 5.3, Puncture: 6.3, Slash: 10.3, Toxin: 12.3 },
      Shrewd: { Impact: 5.5, Puncture: 6.5, Slash: 10.5, Toxin: 12.5 },
      Steadyslam: { Impact: 5, Puncture: 6, Slash: 10, Toxin: 12 },
      Tremor: { Impact: 6.5, Puncture: 7.5, Slash: 11.5, Toxin: 13.5 },
    },
    fireRate: BEAM_FIRE_RATE,
    range: { Brash: 30, Palmaris: 28, Shrewd: 26, Steadyslam: 20, Tremor: 16 },
    magazine: BEAM_MAGAZINE,
    internalName: `${INF}InfBarrelBeam/InfModularBarrelBeamPart`,
    introduced: "29.5",
  },
];

/** Kitgun grips by slot, as Module:Modular/data lists them. */
export const KITGUN_GRIPS: Record<"primary" | "secondary", string[]> = {
  secondary: ["Gibber", "Haymaker", "Lovetap", "Ramble", "Ulnaris"],
  primary: ["Brash", "Palmaris", "Shrewd", "Steadyslam", "Tremor"],
};

export interface AuthoredLoader {
  criticalChance: number;
  criticalMultiplier: number;
  statusChance: number;
  magazine: KitgunMagazineTier;
  reloadTime: number;
}

const loader = (
  criticalChance: number,
  criticalMultiplier: number,
  statusChance: number,
  magazine: KitgunMagazineTier,
  reloadTime: number,
): AuthoredLoader => ({ criticalChance, criticalMultiplier, statusChance, magazine, reloadTime });

/** The same for primary and secondary Kitguns. */
export const KITGUN_LOADERS: Record<string, AuthoredLoader> = {
  Arcroid: loader(0.03, 0, 0.03, "med", 1.5),
  Bashrack: loader(0.07, 0.1, -0.04, "high", 1.7),
  Bellows: loader(0, 0, 0, "highest", 2.1),
  Deepbreath: loader(0, 0, 0, "high", 1.7),
  Flutterfire: loader(-0.08, -0.3, 0.14, "low", 1.3),
  Killstream: loader(0.14, 0.3, -0.08, "low", 1.3),
  "Macro Arcroid": loader(0, 0, 0, "giga-highest", 3.1),
  "Macro Thymoid": loader(0.03, 0, 0.03, "mega-highest", 2.9),
  Ramflare: loader(-0.08, -0.3, 0.14, "high", 1.7),
  Slap: loader(0, 0, 0, "low", 1.3),
  Slapneedle: loader(0.07, 0.1, -0.04, "low", 1.3),
  Sparkfire: loader(-0.04, -0.1, 0.07, "high", 1.7),
  Splat: loader(0.14, 0.3, -0.08, "high", 1.7),
  Stitch: loader(0.07, 0.1, -0.04, "highest", 2.1),
  Swiftfire: loader(-0.04, -0.1, 0.07, "low", 1.3),
  Thunderdrum: loader(-0.04, -0.1, 0.07, "highest", 2.1),
  Thymoid: loader(0, 0, 0, "super-highest", 2.3),
  Zip: loader(0, 0, 0, "lowest", 0.9),
  Zipfire: loader(-0.04, -0.1, 0.07, "lowest", 0.9),
  Zipneedle: loader(0.07, 0.1, -0.04, "lowest", 0.9),
};

export interface AuthoredStrike {
  damage: DamageTable;
  criticalChance: number;
  criticalMultiplier: number;
  statusChance: number;
  /** Added to the grip's base speed. */
  speed: number;
  oneHanded: string;
  twoHanded: string;
  /** Damage factor of the two-handed Zaw. */
  twoHandedFactor: number;
}

const strike = (
  damage: DamageTable,
  criticalChance: number,
  criticalMultiplier: number,
  statusChance: number,
  speed: number,
  oneHanded: string,
  twoHanded: string,
  twoHandedFactor: number,
): AuthoredStrike => ({
  damage,
  criticalChance,
  criticalMultiplier,
  statusChance,
  speed,
  oneHanded,
  twoHanded,
  twoHandedFactor,
});

export const ZAW_STRIKES: Record<string, AuthoredStrike> = {
  Balla: strike(
    { Impact: 11.2, Puncture: 134.4, Slash: 78.4 },
    0.18,
    2,
    0.18,
    0.083,
    "Dagger",
    "Staff",
    1,
  ),
  Cyath: strike(
    { Impact: 46, Puncture: 11.5, Slash: 172.5 },
    0.18,
    2,
    0.18,
    0,
    "Machete",
    "Polearm",
    1.08,
  ),
  Dehtat: strike(
    { Impact: 22.4, Puncture: 112, Slash: 89.6 },
    0.18,
    2,
    0.18,
    0.083,
    "Rapier",
    "Polearm",
    1.09,
  ),
  Dokrahm: strike(
    { Impact: 46.4, Puncture: 108.1, Slash: 154.5 },
    0.18,
    2,
    0.18,
    0.083,
    "Scythe",
    "Heavy Blade",
    0.93,
  ),
  Kronsh: strike({ Impact: 163.8, Slash: 70.2 }, 0.18, 2, 0.18, -0.067, "Machete", "Polearm", 1.07),
  Mewan: strike(
    { Impact: 56, Puncture: 78.4, Slash: 89.6 },
    0.18,
    2,
    0.18,
    -0.067,
    "Sword",
    "Polearm",
    1.09,
  ),
  Ooltha: strike(
    { Impact: 22.4, Puncture: 89.6, Slash: 112 },
    0.18,
    2,
    0.18,
    0,
    "Sword",
    "Staff",
    1,
  ),
  "Plague Keewar": strike(
    { Impact: 88, Puncture: 57, Slash: 91, Viral: 70 },
    0.18,
    2,
    0.22,
    -0.033,
    "Scythe",
    "Staff",
    0.85,
  ),
  "Plague Kripath": strike(
    { Impact: 30, Puncture: 70, Slash: 49, Viral: 64 },
    0.22,
    2.2,
    0.18,
    0.033,
    "Rapier",
    "Polearm",
    1.08,
  ),
  Rabvee: strike(
    { Impact: 140.4, Puncture: 11.7, Slash: 81.9 },
    0.18,
    2,
    0.18,
    -0.067,
    "Machete",
    "Hammer",
    1.08,
  ),
  Sepfahn: strike(
    { Impact: 22.6, Puncture: 56.5, Slash: 146.9 },
    0.2,
    2,
    0.2,
    0,
    "Nikana",
    "Staff",
    1,
  ),
};

/** Stance polarity and range of each Zaw class (Zaw page, Strikes table). */
export const ZAW_CLASSES: Record<string, { stance: Polarity; range: number }> = {
  Dagger: { stance: "madurai", range: 1.7 },
  Staff: { stance: "madurai", range: 3 },
  Machete: { stance: "zenurik", range: 2.6 },
  Polearm: { stance: "naramon", range: 3 },
  Rapier: { stance: "naramon", range: 2.5 },
  Scythe: { stance: "zenurik", range: 1.7 },
  "Heavy Blade": { stance: "madurai", range: 3 },
  Sword: { stance: "madurai", range: 2.5 },
  Hammer: { stance: "madurai", range: 3 },
  Nikana: { stance: "madurai", range: 2.5 },
};

/** Damage added, base speed and hands of each Zaw grip. */
export const ZAW_GRIPS: Record<string, { damage: number; speed: number; twoHanded: boolean }> = {
  Jayap: { damage: 0, speed: 0.917, twoHanded: true },
  Korb: { damage: 28, speed: 0.783, twoHanded: false },
  Kroostra: { damage: 14, speed: 0.85, twoHanded: true },
  Kwath: { damage: 14, speed: 0.85, twoHanded: false },
  Laka: { damage: 0, speed: 0.917, twoHanded: false },
  Peye: { damage: -4, speed: 1, twoHanded: false },
  "Plague Akwin": { damage: -2, speed: 0.95, twoHanded: false },
  "Plague Bokwin": { damage: 7, speed: 0.883, twoHanded: true },
  Seekalla: { damage: -4, speed: 1, twoHanded: true },
  Shtung: { damage: 28, speed: 0.783, twoHanded: true },
};

/** Damage, speed, critical chance and status chance each link adds. */
export const ZAW_LINKS: Record<
  string,
  { damage: number; speed: number; criticalChance: number; statusChance: number }
> = Object.fromEntries(
  (
    [
      ["Jai", -4, 0.083, 0, 0],
      ["Ruhang", 14, -0.067, 0, 0],
      ["Jai II", -8, 0.167, 0, 0],
      ["Ruhang II", 28, -0.133, 0, 0],
      ["Vargeet Jai", -4, 0.083, 0.07, -0.04],
      ["Vargeet Ruhang", 14, -0.067, 0.07, -0.04],
      ["Ekwana Jai", -4, 0.083, -0.04, 0.07],
      ["Ekwana Ruhang", 14, -0.067, -0.04, 0.07],
      ["Vargeet II Jai", -4, 0.083, 0.14, -0.08],
      ["Vargeet II Ruhang", 14, -0.067, 0.14, -0.08],
      ["Ekwana II Jai", -4, 0.083, -0.08, 0.14],
      ["Ekwana II Ruhang", 14, -0.067, -0.08, 0.14],
      ["Vargeet Jai II", -8, 0.167, 0.07, -0.04],
      ["Vargeet Ruhang II", 28, -0.133, 0.07, -0.04],
      ["Ekwana Jai II", -8, 0.167, -0.04, 0.07],
      ["Ekwana Ruhang II", 28, -0.133, -0.04, 0.07],
    ] as const
  ).map(([name, damage, speed, criticalChance, statusChance]) => [
    name,
    { damage, speed, criticalChance, statusChance },
  ]),
);

/** The parts a new build starts with: the middle of each range, nothing extreme. */
export const DEFAULT_PARTS = {
  kitgun: { secondary: "Ramble", primary: "Shrewd", loader: "Arcroid" },
  zaw: { oneHanded: "Laka", twoHanded: "Jayap", link: "Jai" },
};
