import type { DamageType, WeaponType } from "@cephalon-forge/shared";

/**
 * Weapon stats the engine calculates from effect text. Like Warframe effects, a line must
 * match a pattern exactly, so conditional text ("On Kill: +30% Multishot for 20s") is never
 * counted.
 */
export type WeaponStatId =
  | "damage"
  | "criticalChance"
  | "criticalMultiplier"
  | "statusChance"
  | "fireRate"
  | "multishot"
  | "magazine"
  | "reloadSpeed"
  | "range"
  // Melee only.
  | "slamDamage"
  | "heavyDamage"
  | "windUpSpeed"
  | "comboCriticalChance"
  | "comboStatusChance";

/** Damage types a mod can add: the three physical types and the elements. */
export const PHYSICAL_TYPES = ["impact", "puncture", "slash"] as const;
export const PRIMARY_ELEMENTS = ["heat", "cold", "electricity", "toxin"] as const;
export const COMBINED_ELEMENTS = [
  "blast",
  "radiation",
  "gas",
  "magnetic",
  "viral",
  "corrosive",
] as const;
export type PhysicalType = (typeof PHYSICAL_TYPES)[number];
export type PrimaryElement = (typeof PRIMARY_ELEMENTS)[number];
export type CombinedElement = (typeof COMBINED_ELEMENTS)[number];

export type WeaponEffect =
  | {
      kind: "stat";
      stat: WeaponStatId;
      value: number;
      /** Heavy attacks get value × heavyFactor ("x2 for Heavy Attacks"). */
      heavyFactor?: number;
      text: string;
    }
  | {
      kind: "damageType";
      type: PhysicalType | PrimaryElement | CombinedElement;
      value: number;
      text: string;
    };

export interface WeaponTextEffects {
  effects: WeaponEffect[];
  /** Lines the arsenal doesn't count, with the reason shown to the player. */
  notCounted: { text: string; reason: string }[];
}

const NUMBER = String.raw`([+-]?\d+(?:\.\d+)?)`;
const DAMAGE_TYPE_LABELS: Record<string, PhysicalType | PrimaryElement | CombinedElement> = {
  Impact: "impact",
  Puncture: "puncture",
  Slash: "slash",
  Heat: "heat",
  Cold: "cold",
  Electricity: "electricity",
  Toxin: "toxin",
  Blast: "blast",
  Radiation: "radiation",
  Gas: "gas",
  Magnetic: "magnetic",
  Viral: "viral",
  Corrosive: "corrosive",
};

const STAT_PATTERNS: { stat: WeaponStatId; regex: RegExp; flat?: true }[] = [
  { stat: "damage", regex: new RegExp(`^${NUMBER}% (?:Melee )?Damage$`) },
  // "(x2 for Heavy Attacks)" only changes heavy attacks; the normal attack gets the plain value.
  {
    stat: "criticalChance",
    regex: new RegExp(`^${NUMBER}% Critical Chance(?: \\(x(\\d+) for Heavy Attacks\\))?$`),
  },
  { stat: "criticalMultiplier", regex: new RegExp(`^${NUMBER}% Critical Damage$`) },
  { stat: "statusChance", regex: new RegExp(`^${NUMBER}% Status Chance$`) },
  { stat: "fireRate", regex: new RegExp(`^${NUMBER}% (?:Fire Rate|Attack Speed)$`) },
  { stat: "multishot", regex: new RegExp(`^${NUMBER}% Multishot$`) },
  { stat: "magazine", regex: new RegExp(`^${NUMBER}% Magazine Capacity$`) },
  { stat: "reloadSpeed", regex: new RegExp(`^${NUMBER}% Reload Speed$`) },
  { stat: "range", regex: new RegExp(`^${NUMBER} Range$`), flat: true },
  { stat: "slamDamage", regex: new RegExp(`^${NUMBER}% Slam Attack Damage$`) },
  // Additive with Pressure Point, on heavy attacks and heavy slams only (wiki: Melee).
  { stat: "heavyDamage", regex: new RegExp(`^${NUMBER}% Melee Damage on Heavy Attack$`) },
  { stat: "windUpSpeed", regex: new RegExp(`^${NUMBER}% Heavy Attack Wind Up Speed$`) },
  // Blood Rush and Weeping Wounds: the bonus × (combo multiplier − 1).
  {
    stat: "comboCriticalChance",
    regex: new RegExp(`^${NUMBER}% Critical Chance stacks with Combo Multiplier$`),
  },
  {
    stat: "comboStatusChance",
    regex: new RegExp(`^${NUMBER}% Status Chance per Combo Multiplier$`),
  },
];
const BOW_FIRE_RATE = new RegExp(`^${NUMBER}% Fire Rate \\(x(\\d+) for Bows\\)$`);
const DAMAGE_TYPE = new RegExp(`^${NUMBER}% (${Object.keys(DAMAGE_TYPE_LABELS).join("|")})$`);

const CONDITIONAL = /^On |\bwhen |\bwhile |\bfor \d+(?:\.\d+)?s\b|Stacks up to|^If |\bafter /i;
const FACTION = /Damage to /;

/** Parses one effect line for a weapon of this type, or null when it isn't an arsenal stat. */
export function parseWeaponEffectLine(line: string, weaponType: WeaponType): WeaponEffect | null {
  const text = line.trim();
  const bow = BOW_FIRE_RATE.exec(text);
  if (bow) {
    const factor = weaponType === "bow" ? Number(bow[2]) : 1;
    return { kind: "stat", stat: "fireRate", value: (Number(bow[1]) / 100) * factor, text };
  }
  for (const { stat, regex, flat } of STAT_PATTERNS) {
    const m = regex.exec(text);
    if (m) {
      const value = flat ? Number(m[1]) : Number(m[1]) / 100;
      // "(x2 for Heavy Attacks)": the normal attack gets the plain value.
      return m[2]
        ? { kind: "stat", stat, value, heavyFactor: Number(m[2]), text }
        : { kind: "stat", stat, value, text };
    }
  }
  const d = DAMAGE_TYPE.exec(text);
  if (d)
    return {
      kind: "damageType",
      type: DAMAGE_TYPE_LABELS[d[2]!]!,
      value: Number(d[1]) / 100,
      text,
    };
  return null;
}

function reasonFor(text: string): string {
  if (CONDITIONAL.test(text)) return "Only under a condition (on kill, on hit, when aiming…).";
  if (FACTION.test(text)) return "Only against one faction; enemies come in a later version.";
  return "Not an arsenal stat the calculator covers yet.";
}

/** Effects of a weapon mod or arcane at a rank. */
export function weaponRankEffects(
  item: { rankDescriptions: string[][] | null },
  rank: number,
  weaponType: WeaponType,
): WeaponTextEffects {
  const lines = item.rankDescriptions?.[rank];
  if (!lines) return { effects: [], notCounted: [] };
  const effects: WeaponEffect[] = [];
  const notCounted: { text: string; reason: string }[] = [];
  for (const line of lines) {
    const parsed = parseWeaponEffectLine(line, weaponType);
    if (parsed) effects.push(parsed);
    else notCounted.push({ text: line, reason: reasonFor(line) });
  }
  return { effects, notCounted };
}

export type { DamageType };
