import type { Riven, Weapon } from "@cephalon-forge/shared";
import type { BuildIssue } from "./types";
import { parseWeaponEffectLine, type WeaponEffect, type WeaponTextEffects } from "./weapon-effects";

/**
 * Riven mods (wiki: Riven Mods, researched 2026-12-18). The player types a Riven in; the engine
 * checks it against the Riven rules and counts the traits it can calculate.
 *
 * Disposition is retired: every weapon uses the 1.2 multiplier. A trait's value is
 * base × (rank + 1) / 9 × 1.2 × bonus-or-curse factor × a roll between 0.9 and 1.1.
 */
export type RivenClass = "rifle" | "shotgun" | "pistol" | "melee";

export type RivenUnit = "percent" | "multiplier" | "metres" | "seconds" | "number";

export interface RivenStatDefinition {
  id: string;
  /** As the game names the trait. */
  label: string;
  /** The game's name for it on some Riven classes. */
  labels?: Partial<Record<RivenClass, string>>;
  unit: RivenUnit;
  /** Value at rank 8 before the disposition and bonus factors, by Riven class. */
  base: Partial<Record<RivenClass, number>>;
  /** Some traits only roll as a bonus, some only as a curse. */
  only?: "positive" | "negative";
  /** Shown negative when it helps (Weapon Recoil). */
  inverted?: true;
  /** Only from a Riven Splicer, always positive. */
  spliced?: true;
  /** The arsenal stat line the engine understands, or none when it isn't calculated. */
  line?: (shown: string, cls: RivenClass) => string;
}

const GUNS = (rifle: number, shotgun: number, pistol: number) => ({ rifle, shotgun, pistol });
const ALL = (value: number) => ({ rifle: value, shotgun: value, pistol: value, melee: value });
const MELEE = (value: number) => ({ melee: value });
const element = (id: string, label: string, spliced?: true): RivenStatDefinition => ({
  id,
  label,
  unit: "percent",
  base: ALL(90),
  only: "positive",
  ...(spliced ? { spliced } : {}),
  line: (v) => `${v}% ${label}`,
});
const faction = (id: string, name: string, spliced?: true): RivenStatDefinition => ({
  id,
  label: `Damage to ${name}`,
  unit: "multiplier",
  base: ALL(0.45),
  ...(spliced ? { spliced, only: "positive" as const } : {}),
});

export const RIVEN_STATS: RivenStatDefinition[] = [
  {
    id: "damage",
    label: "Damage",
    labels: { melee: "Melee Damage" },
    unit: "percent",
    base: { rifle: 164.9997, shotgun: 164.7, pistol: 219.6, melee: 164.7 },
    line: (v, cls) => `${v}% ${cls === "melee" ? "Melee " : ""}Damage`,
  },
  {
    id: "criticalChance",
    label: "Critical Chance",
    labels: { melee: "Critical Chance (x2 for Heavy Attacks)" },
    unit: "percent",
    base: { rifle: 149.994, shotgun: 90, pistol: 149.994, melee: 180 },
    line: (v, cls) =>
      cls === "melee" ? `${v}% Critical Chance (x2 for Heavy Attacks)` : `${v}% Critical Chance`,
  },
  {
    id: "criticalDamage",
    label: "Critical Damage",
    unit: "percent",
    base: { rifle: 119.997, shotgun: 90, pistol: 90, melee: 90 },
    line: (v) => `${v}% Critical Damage`,
  },
  {
    id: "statusChance",
    label: "Status Chance",
    unit: "percent",
    base: ALL(90),
    line: (v) => `${v}% Status Chance`,
  },
  {
    id: "fireRate",
    label: "Fire Rate",
    labels: { rifle: "Fire Rate (x2 for Bows)", melee: "Attack Speed" },
    unit: "percent",
    base: { rifle: 60.03, shotgun: 90, pistol: 74.7, melee: 54.9 },
    line: (v, cls) =>
      cls === "melee"
        ? `${v}% Attack Speed`
        : cls === "rifle"
          ? `${v}% Fire Rate (x2 for Bows)`
          : `${v}% Fire Rate`,
  },
  {
    id: "multishot",
    label: "Multishot",
    unit: "percent",
    base: GUNS(90, 119.7, 119.7),
    line: (v) => `${v}% Multishot`,
  },
  {
    id: "magazine",
    label: "Magazine Capacity",
    unit: "percent",
    base: GUNS(49.995, 49.995, 49.995),
    line: (v) => `${v}% Magazine Capacity`,
  },
  {
    id: "reloadSpeed",
    label: "Reload Speed",
    unit: "percent",
    base: GUNS(49.995, 49.995, 49.995),
    line: (v) => `${v}% Reload Speed`,
  },
  { id: "range", label: "Range", unit: "metres", base: MELEE(1.9422), line: (v) => `${v} Range` },
  {
    id: "impact",
    label: "Impact",
    unit: "percent",
    base: ALL(180),
    line: (v) => `${v}% Impact`,
  },
  {
    id: "puncture",
    label: "Puncture",
    unit: "percent",
    base: ALL(180),
    line: (v) => `${v}% Puncture`,
  },
  { id: "slash", label: "Slash", unit: "percent", base: ALL(180), line: (v) => `${v}% Slash` },
  element("cold", "Cold"),
  element("electricity", "Electricity"),
  element("heat", "Heat"),
  element("toxin", "Toxin"),
  {
    id: "ammoMaximum",
    label: "Ammo Maximum",
    unit: "percent",
    base: GUNS(49.95, 90, 90),
  },
  faction("corpus", "Corpus"),
  faction("grineer", "Grineer"),
  faction("infested", "Infested"),
  { id: "projectileSpeed", label: "Projectile Speed", unit: "percent", base: GUNS(90, 90, 90) },
  {
    id: "punchThrough",
    label: "Punch Through",
    unit: "metres",
    base: GUNS(2.7, 2.7, 2.7),
    only: "positive",
  },
  { id: "statusDuration", label: "Status Duration", unit: "percent", base: ALL(99.99) },
  {
    id: "recoil",
    label: "Weapon Recoil",
    unit: "percent",
    base: GUNS(90, 90, 90),
    inverted: true,
  },
  { id: "zoom", label: "Zoom", unit: "percent", base: GUNS(59.994, 41.994, 80.1) },
  { id: "comboDuration", label: "Combo Duration", unit: "seconds", base: MELEE(8.1) },
  {
    id: "comboCountChance",
    label: "Additional Combo Count Chance",
    unit: "percent",
    base: MELEE(58.77),
    only: "positive",
  },
  {
    id: "gainComboChance",
    label: "Chance to Gain Combo Count",
    unit: "percent",
    base: MELEE(104.85),
    only: "negative",
  },
  {
    id: "slideCritical",
    label: "Critical Chance for Slide Attack",
    unit: "percent",
    base: MELEE(120.006),
  },
  { id: "finisherDamage", label: "Finisher Damage", unit: "percent", base: MELEE(119.7) },
  {
    id: "initialCombo",
    label: "Initial Combo",
    unit: "number",
    base: MELEE(24.5016),
    only: "positive",
  },
  {
    id: "heavyAttackEfficiency",
    label: "Heavy Attack Efficiency",
    unit: "percent",
    base: MELEE(73.44),
  },
  // Spliced traits.
  element("blast", "Blast", true),
  element("corrosive", "Corrosive", true),
  element("gas", "Gas", true),
  element("magnetic", "Magnetic", true),
  element("radiation", "Radiation", true),
  element("viral", "Viral", true),
  faction("orokin", "Orokin", true),
  faction("scaldra", "Scaldra", true),
  faction("techrot", "Techrot", true),
  {
    id: "ammoEfficiency",
    label: "Ammo Efficiency",
    unit: "percent",
    base: GUNS(45, 45, 45),
    spliced: true,
    only: "positive",
  },
  {
    id: "reloadWhileHolstered",
    label: "Reload While Holstered",
    unit: "percent",
    base: GUNS(90, 90, 90),
    spliced: true,
    only: "positive",
  },
  {
    id: "statusDamage",
    label: "Status Damage",
    unit: "percent",
    base: ALL(90),
    spliced: true,
    only: "positive",
  },
  {
    id: "weakPointDamage",
    label: "Weak Point Damage",
    unit: "percent",
    base: GUNS(225, 225, 225),
    spliced: true,
    only: "positive",
  },
  {
    id: "weakPointCritical",
    label: "Weak Point Critical Chance",
    unit: "percent",
    base: GUNS(247.5, 247.5, 247.5),
    spliced: true,
    only: "positive",
  },
  {
    id: "windUpSpeed",
    label: "Heavy Attack Wind Up Speed",
    unit: "percent",
    base: MELEE(119.7),
    spliced: true,
    only: "positive",
    line: (v) => `${v}% Heavy Attack Wind Up Speed`,
  },
  {
    id: "heavyDamage",
    label: "Melee Damage on Heavy Attack",
    unit: "percent",
    base: MELEE(119.7),
    spliced: true,
    only: "positive",
    line: (v) => `${v}% Melee Damage on Heavy Attack`,
  },
  {
    id: "slamDamage",
    label: "Slam Attack Damage",
    unit: "percent",
    base: MELEE(119.7),
    spliced: true,
    only: "positive",
    line: (v) => `${v}% Slam Attack Damage`,
  },
  {
    id: "parryAngle",
    label: "Parry Angle",
    unit: "percent",
    base: MELEE(81),
    spliced: true,
    only: "positive",
  },
];

const BY_ID = new Map(RIVEN_STATS.map((s) => [s.id, s]));

export function rivenStat(id: string): RivenStatDefinition | undefined {
  return BY_ID.get(id);
}

/** Rifle Rivens fit non-shotgun primaries, shotgun Rivens shotguns, pistol Rivens secondaries. */
export function rivenClass(weapon: Pick<Weapon, "slot" | "type">): RivenClass {
  if (weapon.slot === "melee" || weapon.slot === "arch-melee") return "melee";
  if (weapon.slot === "secondary") return "pistol";
  return weapon.type === "shotgun" ? "shotgun" : "rifle";
}

/** Traits a Riven for this weapon can have, in the order the editor lists them. */
export function rivenStatsFor(weapon: Pick<Weapon, "slot" | "type">): RivenStatDefinition[] {
  const cls = rivenClass(weapon);
  return RIVEN_STATS.filter((s) => s.base[cls] !== undefined);
}

/** Whether a trait value, as the game shows it, is a bonus. */
export function isRivenBonus(def: RivenStatDefinition, value: number): boolean {
  if (def.unit === "multiplier") return value > 1;
  return def.inverted ? value < 0 : value > 0;
}

/** The wiki's bonus and curse factors by the number of bonuses and whether there's a curse. */
export function rivenFactor(bonuses: number, curse: boolean, bonus: boolean): number {
  if (!bonus) return bonuses === 3 ? -0.75 : -0.495;
  if (bonuses === 3) return curse ? 0.9375 : 0.75;
  return curse ? 1.2375 : 0.99;
}

export const RIVEN_DISPOSITION = 1.2;

/** The values a trait can show at this rank, lowest roll to highest. */
export function rivenValueRange(
  def: RivenStatDefinition,
  cls: RivenClass,
  rank: number,
  bonuses: number,
  curse: boolean,
  bonus: boolean,
): { min: number; max: number } | null {
  const base = def.base[cls];
  if (base === undefined) return null;
  const v = base * ((rank + 1) / 9) * RIVEN_DISPOSITION * rivenFactor(bonuses, curse, bonus);
  const shown = (w: number) =>
    def.unit === "multiplier" ? 1 + v * w : (def.inverted ? -1 : 1) * v * w;
  const a = shown(0.9);
  const b = shown(1.1);
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

/** Rounding slack: the game shows percents to 0.1 and multipliers to 0.01. */
const SLACK: Record<RivenUnit, number> = {
  percent: 0.1,
  multiplier: 0.01,
  metres: 0.05,
  seconds: 0.05,
  number: 0.5,
};

export function rivenLabel(def: RivenStatDefinition, cls: RivenClass): string {
  return def.labels?.[cls] ?? def.label;
}

export function formatRivenValue(def: RivenStatDefinition, value: number, cls: RivenClass): string {
  const n = Number(value.toFixed(def.unit === "multiplier" ? 2 : 1));
  const label = rivenLabel(def, cls);
  const sign = n >= 0 ? "+" : "";
  switch (def.unit) {
    case "multiplier":
      return `x${n} ${label}`;
    case "percent":
      return `${sign}${n}% ${label}`;
    case "metres":
      return `${sign}${n} m ${label}`;
    case "seconds":
      return `${sign}${n} s ${label}`;
    default:
      return `${sign}${n} ${label}`;
  }
}

/**
 * Checks a Riven against the rules: 2 or 3 bonuses and at most one curse, traits this weapon
 * class can roll, no repeats. Values outside the rollable range are warnings, since the
 * player may have typed them from an older Riven.
 */
export function checkRiven(
  riven: Riven,
  weapon: Weapon,
  slotId?: string,
): { errors: BuildIssue[]; warnings: BuildIssue[] } {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const at = slotId ? { slotId } : {};
  const cls = rivenClass(weapon);
  const seen = new Set<string>();
  let bonuses = 0;
  let curses = 0;
  const known: { def: RivenStatDefinition; value: number; bonus: boolean }[] = [];

  for (const s of riven.stats) {
    const def = rivenStat(s.statId);
    if (!def) {
      errors.push({
        code: "RIVEN_UNKNOWN_STAT",
        message: `Unknown Riven trait "${s.statId}".`,
        ...at,
      });
      continue;
    }
    if (seen.has(def.id)) {
      errors.push({
        code: "RIVEN_REPEATED_STAT",
        message: `${rivenLabel(def, cls)} appears twice.`,
        ...at,
      });
      continue;
    }
    seen.add(def.id);
    if (def.base[cls] === undefined) {
      errors.push({
        code: "RIVEN_STAT_NOT_FOR_CLASS",
        message: `${cls[0]!.toUpperCase()}${cls.slice(1)} Rivens can't have ${def.label}.`,
        ...at,
      });
      continue;
    }
    const neutral = def.unit === "multiplier" ? s.value === 1 : s.value === 0;
    if (neutral) {
      errors.push({ code: "RIVEN_ZERO_STAT", message: `${def.label} has no value.`, ...at });
      continue;
    }
    const bonus = isRivenBonus(def, s.value);
    if (def.only === "positive" && !bonus) {
      errors.push({
        code: "RIVEN_CURSE_NOT_ALLOWED",
        message: `${def.label} is never a curse on a Riven.`,
        ...at,
      });
      continue;
    }
    if (def.only === "negative" && bonus) {
      errors.push({
        code: "RIVEN_BONUS_NOT_ALLOWED",
        message: `${def.label} is only ever a curse on a Riven.`,
        ...at,
      });
      continue;
    }
    if (bonus) bonuses++;
    else curses++;
    known.push({ def, value: s.value, bonus });
  }

  if (bonuses < 2 || bonuses > 3) {
    errors.push({
      code: "RIVEN_BONUS_COUNT",
      message: `A Riven has 2 or 3 bonuses; this one has ${bonuses}.`,
      ...at,
    });
  }
  if (curses > 1) {
    errors.push({
      code: "RIVEN_CURSE_COUNT",
      message: `A Riven has at most one curse; this one has ${curses}.`,
      ...at,
    });
  }

  if (errors.length === 0) {
    for (const { def, value, bonus } of known) {
      const range = rivenValueRange(def, cls, riven.rank, bonuses, curses === 1, bonus);
      if (!range) continue;
      const slack = SLACK[def.unit];
      if (value < range.min - slack || value > range.max + slack) {
        warnings.push({
          code: "RIVEN_VALUE_OUT_OF_RANGE",
          message: `${formatRivenValue(def, value, cls)} is outside what a rank ${riven.rank} Riven rolls with ${bonuses} bonuses${curses ? " and a curse" : ""} (${formatRivenValue(def, range.min, cls)} to ${formatRivenValue(def, range.max, cls)}).`,
          ...at,
        });
      }
    }
  }

  // Weapons with under 25% of a physical type usually can't roll it.
  for (const { def } of known) {
    if (def.id === "impact" || def.id === "puncture" || def.id === "slash") {
      const share = (weapon.stats.damage[def.id] ?? 0) / (weapon.stats.totalDamage || 1);
      if (share < 0.25) {
        warnings.push({
          code: "RIVEN_UNLIKELY_STAT",
          message: `${weapon.name} has under 25% ${def.label}, so its Rivens usually can't roll it.`,
          ...at,
        });
      }
    }
  }

  return { errors, warnings };
}

/** The Riven's traits as effects: arsenal stats the engine counts, the rest not counted. */
export function rivenEffects(riven: Riven, weapon: Weapon): WeaponTextEffects {
  const cls = rivenClass(weapon);
  const effects: WeaponEffect[] = [];
  const notCounted: { text: string; reason: string }[] = [];
  for (const s of riven.stats) {
    const def = rivenStat(s.statId);
    if (!def || def.base[cls] === undefined) continue;
    const shown = `${s.value >= 0 ? "+" : ""}${s.value}`;
    const parsed = def.line ? parseWeaponEffectLine(def.line(shown, cls), weapon.type) : null;
    if (parsed) effects.push({ ...parsed, text: formatRivenValue(def, s.value, cls) });
    else
      notCounted.push({
        text: formatRivenValue(def, s.value, cls),
        reason:
          def.unit === "multiplier"
            ? "Only against one faction; enemies come in a later version."
            : "Not an arsenal stat the calculator covers yet.",
      });
  }
  return { effects, notCounted };
}
