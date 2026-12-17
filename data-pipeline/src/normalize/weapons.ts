import {
  DAMAGE_TYPES,
  type Damage,
  type DamageType,
  type Weapon,
  type WeaponAttack,
  type WeaponSlot,
  type WeaponType,
} from "@cephalon-forge/shared";
import { derivedWeaponTags, normalizeTag } from "../authored/weapon-mod-groups";
import type { IssueLog } from "../issues";
import type { RawAttack, RawWeapon } from "../raw-schemas";
import { slugify, stripGameMarkup } from "../text";
import type { WikiData } from "./wiki";

const SLOT_BY_CATEGORY: Record<string, WeaponSlot> = {
  LongGuns: "primary",
  Pistols: "secondary",
  Melee: "melee",
};

const TYPE_BY_SOURCE: Record<string, WeaponType> = {
  Rifle: "rifle",
  Shotgun: "shotgun",
  Bow: "bow",
  Sniper: "sniper",
  Launcher: "launcher",
  Pistol: "pistol",
  "Dual Pistols": "dual-pistols",
  Throwing: "throwing",
};

/** Why some source records aren't weapons we can build yet. */
const EXCLUDED_CATEGORIES: Record<string, string> = {
  OperatorAmps: "Operator amp (planned with Operator and Drifter)",
};
const EXCLUDED_TYPES: Record<string, string> = {
  "Zaw Component": "Zaw part (planned with Kitguns and Zaws)",
};

/**
 * The source stores single-precision floats (0.30000001, 15.000001). Six significant
 * digits removes that noise without changing any real value.
 */
export function clean(value: number): number {
  return Number(value.toPrecision(6));
}

const optional = (value: number | undefined): number | null =>
  value === undefined ? null : clean(value);

function damageOf(raw: Record<string, number>, where: string, log: IssueLog): Damage {
  const known = new Set<string>(DAMAGE_TYPES);
  const damage: Damage = {};
  for (const [type, amount] of Object.entries(raw)) {
    if (!amount || type === "total") continue;
    if (!known.has(type)) {
      log.warn("UNKNOWN_DAMAGE_TYPE", `${where}: damage type "${type}" (${amount}) is left out`);
      continue;
    }
    damage[type as DamageType] = clean(amount);
  }
  return damage;
}

function attackOf(raw: RawAttack, weapon: string, log: IssueLog): WeaponAttack {
  return {
    name: raw.name,
    damage: damageOf(raw.damage, `${weapon} / ${raw.name}`, log),
    // Attacks give chances in percent; the weapon's own fields are fractions.
    criticalChance: clean((raw.crit_chance ?? 0) / 100),
    criticalMultiplier: clean(raw.crit_mult ?? 0),
    statusChance: clean((raw.status_chance ?? 0) / 100),
    fireRate: clean(raw.speed ?? 0),
    shotType: raw.shot_type ?? null,
    chargeTime: optional(raw.charge_time),
  };
}

export function normalizeWeapons(
  raws: RawWeapon[],
  wiki: WikiData,
  dataset: string,
  log: IssueLog,
): { weapons: Weapon[]; excluded: { name: string; reason: string }[] } {
  const weapons: Weapon[] = [];
  const excluded: { name: string; reason: string }[] = [];

  for (const raw of raws) {
    const category = raw.productCategory ?? "";
    if (EXCLUDED_TYPES[raw.type]) {
      excluded.push({ name: raw.name, reason: EXCLUDED_TYPES[raw.type]! });
      continue;
    }
    if (EXCLUDED_CATEGORIES[category]) {
      excluded.push({ name: raw.name, reason: EXCLUDED_CATEGORIES[category]! });
      continue;
    }
    const slot = SLOT_BY_CATEGORY[category];
    if (!slot) {
      log.error("UNKNOWN_WEAPON_CATEGORY", `${raw.name}: product category "${category}"`);
      continue;
    }
    // A few melee weapons carry a gun type in the source; the slot decides.
    const type = slot === "melee" ? "melee" : TYPE_BY_SOURCE[raw.type];
    if (!type) {
      log.error("UNKNOWN_WEAPON_TYPE", `${raw.name}: type "${raw.type}"`);
      continue;
    }

    const info = wiki.weapons.get(raw.uniqueName);
    if (!info) {
      log.warn("NOT_ON_WIKI", `${raw.name} (${raw.uniqueName}) has no wiki entry, so no class`);
      excluded.push({ name: raw.name, reason: `no wiki entry for ${raw.uniqueName}` });
      continue;
    }
    if (info.Class === "Exalted Weapon") {
      excluded.push({ name: raw.name, reason: "Exalted weapon (modded through its Warframe)" });
      continue;
    }

    for (const field of [
      "criticalChance",
      "criticalMultiplier",
      "procChance",
      "fireRate",
    ] as const) {
      if (raw[field] === undefined)
        log.error("MISSING_FIELD", `Weapon ${raw.name}: ${field} missing`);
    }
    if (slot !== "melee" && raw.magazineSize === undefined) {
      log.info("NO_MAGAZINE", `Weapon ${raw.name}: no magazine size (beam, charge or similar)`);
    }

    weapons.push({
      id: slugify(raw.name),
      name: raw.name,
      slot,
      type,
      classId: slugify(info.Class),
      className: info.Class,
      familyName: info.Family ?? raw.name,
      description: stripGameMarkup(raw.description ?? ""),
      masteryRequirement: raw.masteryReq ?? 0,
      maxRank: raw.maxLevelCap ?? 30,
      polarities: {
        normal: raw.polarities ?? [],
        exilus: raw.exilusPolarity ?? null,
        stance: raw.stancePolarity ?? null,
      },
      compatibilityTags: [
        ...new Set([
          ...(info.CompatibilityTags ?? []).map(normalizeTag).filter(Boolean),
          ...derivedWeaponTags({ trigger: raw.trigger ?? null, className: info.Class }),
        ]),
      ].sort(),
      trigger: raw.trigger ?? null,
      stats: {
        damage: damageOf(raw.damage ?? {}, raw.name, log),
        totalDamage: clean(raw.totalDamage ?? 0),
        criticalChance: clean(raw.criticalChance ?? 0),
        criticalMultiplier: clean(raw.criticalMultiplier ?? 0),
        statusChance: clean(raw.procChance ?? 0),
        fireRate: clean(raw.fireRate ?? 0),
        multishot: slot === "melee" ? null : clean(raw.multishot ?? 1),
        magazineSize: raw.magazineSize === undefined ? null : Math.round(raw.magazineSize),
        reloadTime: optional(raw.reloadTime),
      },
      melee:
        slot === "melee"
          ? {
              range: clean(raw.range ?? 0),
              followThrough: optional(raw.followThrough),
              blockingAngle: optional(raw.blockingAngle),
              comboDuration: optional(raw.comboDuration),
              heavyAttackDamage: optional(raw.heavyAttackDamage),
              windUp: optional(raw.windUp),
              slamAttack: optional(raw.slamAttack),
              heavySlamAttack: optional(raw.heavySlamAttack),
              slideAttack: optional(raw.slideAttack),
            }
          : null,
      attacks: (raw.attacks ?? []).map((a) => attackOf(a, raw.name, log)),
      disposition:
        raw.disposition && raw.disposition >= 1 && raw.disposition <= 5
          ? Math.round(raw.disposition)
          : null,
      isPrime: raw.isPrime ?? false,
      vaulted: raw.vaulted ?? null,
      releaseDate: raw.releaseDate ?? null,
      introducedIn: raw.introduced?.name ?? null,
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }
  return { weapons, excluded };
}
