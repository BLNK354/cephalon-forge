import {
  MODULAR_WEAPON_PARTS,
  modularStats,
  weaponPartFits,
  type BuildConfiguration,
  type Weapon,
  type WeaponPart,
  type WeaponPartKind,
} from "@cephalon-forge/shared";
import type { RuleKey } from "./rules/registry";
import type { BuildIssue } from "./types";

/** A Kitgun's or Zaw's own arcane slot, for Kitgun (Pax, Residual) or Zaw (Exodia) arcanes. */
export const MODULAR_ARCANE_SLOT = "arcane-modular";

export type WeaponPartsConfiguration = NonNullable<BuildConfiguration["weaponParts"]>;

/** What a Kitgun or Zaw is built with, for showing beside the stats. */
export interface ModularWeaponResult {
  kind: "kitgun" | "zaw";
  gilded: boolean;
  /** The parts in use (the defaults stand in for a missing or wrong one). */
  grip: WeaponPart;
  loader: WeaponPart | null;
  link: WeaponPart | null;
  /** A beam Kitgun's range with this grip, in metres. */
  range: number | null;
}

const PART_LABELS: Record<WeaponPartKind, string> = {
  grip: "grip",
  loader: "loader",
  link: "link",
};

/** A new Kitgun or Zaw build: its default parts, gilded. Undefined for other weapons. */
export function defaultWeaponParts(weapon: Weapon): WeaponPartsConfiguration | undefined {
  if (!weapon.modular) return undefined;
  return { gilded: true, ...weapon.modular.defaultParts };
}

/**
 * The weapon as built from the chosen parts: its stats (and a Kitgun's attack) worked out from
 * them. Wrong or missing parts are errors, and the default part stands in so the rest of the
 * build still calculates. Other weapons come back as they are.
 */
export function assembleModularWeapon(
  weapon: Weapon,
  config: BuildConfiguration,
  parts: ReadonlyMap<string, WeaponPart>,
  errors: BuildIssue[],
  rules: Set<RuleKey>,
): { weapon: Weapon; modular: ModularWeaponResult | null; gilded: boolean } {
  const m = weapon.modular;
  if (!m) {
    if (config.weaponParts) {
      errors.push({ code: "NOT_MODULAR", message: `${weapon.name} isn't built from parts.` });
    }
    return { weapon, modular: null, gilded: true };
  }
  rules.add("modularWeaponParts");
  const chosen = config.weaponParts ?? defaultWeaponParts(weapon)!;
  const needed: readonly WeaponPartKind[] = MODULAR_WEAPON_PARTS[m.kind];
  const pick = (kind: WeaponPartKind): WeaponPart | null => {
    const id = chosen[kind];
    const fallback = m.defaultParts[kind];
    const fallbackPart = fallback ? (parts.get(fallback) ?? null) : null;
    if (!needed.includes(kind)) {
      if (id) {
        errors.push({
          code: "WRONG_PART",
          message: `A ${m.kind === "kitgun" ? "Kitgun" : "Zaw"} has no ${PART_LABELS[kind]}.`,
        });
      }
      return null;
    }
    if (!id) {
      errors.push({
        code: "MISSING_PART",
        message: `Choose ${weapon.name}'s ${PART_LABELS[kind]}.`,
      });
      return fallbackPart;
    }
    const part = parts.get(id);
    if (!part) {
      errors.push({ code: "UNKNOWN_PART", message: `Unknown part "${id}".` });
      return fallbackPart;
    }
    if (part.part !== kind || !weaponPartFits(part, weapon)) {
      errors.push({
        code: "WRONG_PART",
        message: `${part.name} doesn't fit ${weapon.name} as its ${PART_LABELS[kind]}.`,
      });
      return fallbackPart;
    }
    return part;
  };
  const grip = pick("grip");
  const loader = pick("loader");
  const link = pick("link");
  const stats = grip
    ? modularStats(m, weapon.stats, { grip, loader: loader ?? undefined, link: link ?? undefined })
    : null;
  if (!grip || !stats) {
    // Only when the catalog's own default parts are missing; the pipeline checks they aren't.
    errors.push({ code: "UNKNOWN_PART", message: `${weapon.name}'s parts can't be found.` });
    return { weapon, modular: null, gilded: chosen.gilded };
  }
  const built: Weapon = {
    ...weapon,
    stats,
    attacks: weapon.attacks.map((a) => ({
      ...a,
      damage: stats.damage,
      criticalChance: stats.criticalChance,
      criticalMultiplier: stats.criticalMultiplier,
      statusChance: stats.statusChance,
      fireRate: stats.fireRate,
    })),
  };
  const range = m.kind === "kitgun" && m.rangeByGrip ? (m.rangeByGrip[grip.id] ?? null) : null;
  return {
    weapon: built,
    modular: { kind: m.kind, gilded: chosen.gilded, grip, loader, link, range },
    gilded: chosen.gilded,
  };
}
