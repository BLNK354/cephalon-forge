import type { Damage, DamageType } from "@cephalon-forge/shared";
import {
  COMBINED_ELEMENTS,
  PHYSICAL_TYPES,
  PRIMARY_ELEMENTS,
  type CombinedElement,
  type PhysicalType,
  type PrimaryElement,
} from "./weapon-effects";

/** Damage bonuses from mods, as fractions (+165% = 1.65). */
export interface DamageBonuses {
  /** Serration, Pressure Point and the like: multiply every type. */
  damage: number;
  physical: Partial<Record<PhysicalType, number>>;
  /** Primary elements in slot order; a second mod of an element adds to the first one's place. */
  elements: { type: PrimaryElement; bonus: number }[];
  /** Mods that add a combined element directly (Magnetic Capacity). */
  combined: Partial<Record<CombinedElement, number>>;
}

export function emptyBonuses(): DamageBonuses {
  return { damage: 0, physical: {}, elements: [], combined: {} };
}

/** Adds an element bonus at its first place in slot order. */
export function addElement(bonuses: DamageBonuses, type: PrimaryElement, bonus: number): void {
  const existing = bonuses.elements.find((e) => e.type === type);
  if (existing) existing.bonus += bonus;
  else bonuses.elements.push({ type, bonus });
}

const COMBINATIONS: Record<string, CombinedElement> = {
  "cold+heat": "blast",
  "electricity+heat": "radiation",
  "heat+toxin": "gas",
  "cold+electricity": "magnetic",
  "cold+toxin": "viral",
  "electricity+toxin": "corrosive",
};

export function combine(a: PrimaryElement, b: PrimaryElement): CombinedElement {
  return COMBINATIONS[[a, b].sort().join("+")]!;
}

export interface ModdedDamage {
  /** Per projectile, each type rounded to 1/32 of base damage, then damage mods applied. */
  damage: Partial<Record<DamageType, number>>;
  /** Sum of `damage`: what a non-critical projectile deals before enemy modifiers. */
  total: number;
  /** The arsenal's total line per projectile, which isn't rounded by type. */
  arsenalTotal: number;
}

const isPhysical = (t: string): t is PhysicalType =>
  (PHYSICAL_TYPES as readonly string[]).includes(t);
const isPrimary = (t: string): t is PrimaryElement =>
  (PRIMARY_ELEMENTS as readonly string[]).includes(t);

/**
 * Damage per projectile after mods (wiki: Damage/Calculation and Damage).
 * - Physical mods raise only that type of the weapon's base damage.
 * - Elemental mods add a share of the whole base damage. Elements combine in pairs in slot
 *   order; the weapon's own primary elements join last, unless a mod of the same element is
 *   equipped, in which case they join at that mod's place.
 * - The weapon's own combined elements (Detron's Radiation) never combine further.
 * - Each type is rounded to the nearest 1/32 of the base damage, then damage mods multiply.
 */
export function modDamage(base: Damage, bonuses: DamageBonuses): ModdedDamage {
  const entries = Object.entries(base) as [DamageType, number][];
  const baseTotal = entries.reduce((sum, [, v]) => sum + v, 0);
  if (baseTotal <= 0) return { damage: {}, total: 0, arsenalTotal: 0 };

  const raw: Partial<Record<DamageType, number>> = {};
  const add = (type: DamageType, value: number) => {
    if (value > 0) raw[type] = (raw[type] ?? 0) + value;
  };

  for (const [type, value] of entries) {
    if (isPhysical(type)) add(type, value * Math.max(0, 1 + (bonuses.physical[type] ?? 0)));
    else if (!isPrimary(type)) add(type, value); // combined, Void, Tau: kept as they are
  }

  const order = bonuses.elements.map((e) => ({ type: e.type, amount: baseTotal * e.bonus }));
  for (const type of PRIMARY_ELEMENTS) {
    const own = base[type] ?? 0;
    if (!own) continue;
    const place = order.find((e) => e.type === type);
    if (place) place.amount += own;
    else order.push({ type, amount: own });
  }
  for (let i = 0; i < order.length; i += 2) {
    const a = order[i]!;
    const b = order[i + 1];
    if (b) add(combine(a.type, b.type), a.amount + b.amount);
    else add(a.type, a.amount);
  }
  for (const type of COMBINED_ELEMENTS) add(type, baseTotal * (bonuses.combined[type] ?? 0));

  const scale = baseTotal / 32;
  const multiplier = Math.max(0, 1 + bonuses.damage);
  const damage: Partial<Record<DamageType, number>> = {};
  let total = 0;
  for (const [type, value] of Object.entries(raw) as [DamageType, number][]) {
    const rounded = Math.round(value / scale) * scale * multiplier;
    if (rounded <= 0) continue;
    damage[type] = rounded;
    total += rounded;
  }

  const elementShare =
    bonuses.elements.reduce((sum, e) => sum + e.bonus, 0) +
    Object.values(bonuses.combined).reduce((sum, v) => sum + (v ?? 0), 0);
  const physicalShare = PHYSICAL_TYPES.reduce(
    (sum, t) => sum + ((base[t] ?? 0) / baseTotal) * (bonuses.physical[t] ?? 0),
    0,
  );
  const arsenalTotal = baseTotal * Math.max(0, 1 + elementShare + physicalShare) * multiplier;

  return { damage, total, arsenalTotal };
}
