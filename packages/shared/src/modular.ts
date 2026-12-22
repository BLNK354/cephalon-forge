import type { Damage, ModularWeapon, WeaponPart, WeaponStats } from "./schemas/catalog";

/**
 * A Kitgun's or Zaw's stats with the chosen parts, as the wiki works them out (Kitgun and Zaw
 * pages; checked against the wiki's generated Kitgun build table and its Zaw Stats table):
 *
 * - Kitgun: the Chamber's damage and fire rate for that grip; the loader adds critical chance,
 *   critical multiplier and status chance to the Chamber's, picks which of the Chamber's
 *   magazine sizes it gets and sets the reload time.
 * - Zaw: the Strike's damage plus the grip's and the link's, times the Strike's two-handed
 *   factor for a two-handed Zaw, split like the Strike's own damage. Attack speed is the grip's
 *   plus the Strike's and the link's; the link adds critical and status chance.
 *
 * `base` is the weapon's stored stats, for what the parts don't change (multishot).
 * Returns null when a part is missing or doesn't belong.
 */
export function modularStats(
  modular: ModularWeapon,
  base: WeaponStats,
  parts: {
    grip: WeaponPart | undefined;
    loader?: WeaponPart | undefined;
    link?: WeaponPart | undefined;
  },
): WeaponStats | null {
  const grip = parts.grip;
  if (!grip || grip.part !== "grip" || grip.modular !== modular.kind) return null;
  if (modular.kind === "kitgun") {
    const loader = parts.loader;
    if (!loader || loader.part !== "loader" || !loader.magazineTier) return null;
    const damage = modular.damageByGrip[grip.id];
    const fireRate = modular.fireRateByGrip[grip.id];
    const magazine = modular.magazineByTier[loader.magazineTier];
    if (!damage || fireRate === undefined || magazine === undefined) return null;
    return {
      ...base,
      damage: roundDamage(damage),
      totalDamage: round(sum(damage)),
      criticalChance: round(modular.criticalChance + loader.criticalChance),
      criticalMultiplier: round(modular.criticalMultiplier + loader.criticalMultiplier),
      statusChance: round(modular.statusChance + loader.statusChance),
      fireRate,
      magazineSize: magazine,
      reloadTime: loader.reloadTime,
    };
  }
  const link = parts.link;
  if (!link || link.part !== "link") return null;
  if (grip.hands !== modular.hands) return null;
  const strikeTotal = sum(modular.damage);
  if (strikeTotal <= 0) return null;
  const factor = modular.hands === "two-handed" ? modular.damageFactor : 1;
  const total = (strikeTotal + grip.damage + link.damage) * factor;
  const damage: Damage = {};
  for (const [type, amount] of Object.entries(modular.damage) as [keyof Damage, number][]) {
    damage[type] = round((amount * total) / strikeTotal);
  }
  return {
    ...base,
    damage,
    totalDamage: round(total),
    criticalChance: round(modular.criticalChance + link.criticalChance),
    criticalMultiplier: modular.criticalMultiplier,
    statusChance: round(modular.statusChance + link.statusChance),
    fireRate: round(grip.speed + modular.speed + link.speed),
    multishot: null,
    magazineSize: null,
    reloadTime: null,
  };
}

const sum = (damage: Damage) => Object.values(damage).reduce<number>((a, b) => a + (b ?? 0), 0);
const round = (n: number) => Number(n.toFixed(4));
const roundDamage = (damage: Damage): Damage =>
  Object.fromEntries(Object.entries(damage).map(([t, v]) => [t, round(v ?? 0)])) as Damage;
