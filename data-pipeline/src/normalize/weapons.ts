import {
  DAMAGE_TYPES,
  isMeleeSlot,
  type Damage,
  type DamageType,
  type Weapon,
  type WeaponAttack,
  type WeaponSlot,
  type WeaponType,
} from "@cephalon-forge/shared";
import { derivedWeaponTags, normalizeTag } from "../authored/weapon-mod-groups";
import type { IssueLog } from "../issues";
import type { RawAttack, RawWeapon, WikiAttack } from "../raw-schemas";
import { slugify, stripGameMarkup } from "../text";
import { wikiEntry, type WikiData } from "./wiki";

const SLOT_BY_CATEGORY: Record<string, WeaponSlot> = {
  LongGuns: "primary",
  Pistols: "secondary",
  Melee: "melee",
  SpaceGuns: "arch-gun",
  SpaceMelee: "arch-melee",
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

const COMPANION_WEAPON_CATEGORY = "SentinelWeapons";

/**
 * Robotic weapons by the wiki's class: each takes the mods of its type (Sentinel page,
 * https://wiki.warframe.com/w/Sentinel, read 2026-12-18), so a Sweeper takes shotgun mods
 * and Burst Laser pistol mods. Deconstructor is a glaive and takes melee mods.
 */
const ROBOTIC_BY_CLASS: Record<string, { slot: WeaponSlot; type: WeaponType }> = {
  Rifle: { slot: "primary", type: "rifle" },
  "Sniper Rifle": { slot: "primary", type: "sniper" },
  Shotgun: { slot: "primary", type: "shotgun" },
  Pistol: { slot: "secondary", type: "pistol" },
  Glaive: { slot: "melee", type: "melee" },
  /** Hound weapons: "Hound weapons use Melee Mods" (Hound (Companion) page). */
  Melee: { slot: "melee", type: "melee" },
};

/** Beasts whose claws aren't built yet: Venari belongs to Khora's ability. */
const EXCLUDED_CLAW_USERS = new Set(["Venari", "Venari Prime"]);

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
    if (category === COMPANION_WEAPON_CATEGORY) {
      const weapon = roboticWeapon(raw, wiki, dataset, log, excluded);
      if (weapon) weapons.push(weapon);
      continue;
    }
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
    // A few melee weapons carry a gun type in the source; the slot decides. Arch-guns and
    // arch-melee are their own type: only arch-gun and arch-melee mods fit them.
    const type =
      slot === "melee" || slot === "arch-gun" || slot === "arch-melee"
        ? slot
        : TYPE_BY_SOURCE[raw.type];
    if (!type) {
      log.error("UNKNOWN_WEAPON_TYPE", `${raw.name}: type "${raw.type}"`);
      continue;
    }

    const info = wikiEntry(
      wiki.weapons,
      wiki.weaponsByName,
      raw.uniqueName,
      raw.name,
      slot === "arch-gun" || slot === "arch-melee",
    );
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
    const melee = isMeleeSlot(slot);
    if (!melee && raw.magazineSize === undefined) {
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
        multishot: melee ? null : clean(raw.multishot ?? 1),
        magazineSize: raw.magazineSize === undefined ? null : Math.round(raw.magazineSize),
        reloadTime: optional(raw.reloadTime),
      },
      melee: melee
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
      atmosphere: slot === "arch-gun" ? heavyWeaponStats(raw, wiki, log) : null,
      companion: null,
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
  weapons.push(...beastClaws(wiki, log, excluded));
  return { weapons, excluded };
}

/** A sentinel's weapon from SentinelWeapons.json, typed by the wiki's class. */
function roboticWeapon(
  raw: RawWeapon,
  wiki: WikiData,
  dataset: string,
  log: IssueLog,
  excluded: { name: string; reason: string }[],
): Weapon | null {
  const info = wiki.weapons.get(raw.uniqueName);
  if (!info) {
    log.warn("NOT_ON_WIKI", `${raw.name} (${raw.uniqueName}) has no wiki entry, so no class`);
    excluded.push({ name: raw.name, reason: `no wiki entry for ${raw.uniqueName}` });
    return null;
  }
  const kind = ROBOTIC_BY_CLASS[info.Class];
  if (!kind) {
    log.error("UNKNOWN_WEAPON_TYPE", `${raw.name}: robotic weapon class "${info.Class}"`);
    return null;
  }
  const melee = kind.slot === "melee";
  return {
    id: slugify(raw.name),
    name: raw.name,
    slot: kind.slot,
    type: kind.type,
    classId: slugify(info.Class),
    className: info.Class,
    familyName: info.Family ?? raw.name,
    description: stripGameMarkup(raw.description ?? ""),
    masteryRequirement: raw.masteryReq ?? 0,
    maxRank: raw.maxLevelCap ?? 30,
    polarities: { normal: raw.polarities ?? [], exilus: null, stance: null },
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
      multishot: melee ? null : clean(raw.multishot ?? 1),
      magazineSize: raw.magazineSize === undefined ? null : Math.round(raw.magazineSize),
      reloadTime: optional(raw.reloadTime),
    },
    melee: melee
      ? {
          range: clean(raw.range ?? 0),
          followThrough: optional(raw.followThrough),
          blockingAngle: optional(raw.blockingAngle),
          comboDuration: null,
          heavyAttackDamage: null,
          windUp: null,
          slamAttack: null,
          heavySlamAttack: null,
          slideAttack: null,
        }
      : null,
    attacks: (raw.attacks ?? []).map((a) => attackOf(a, raw.name, log)),
    atmosphere: null,
    companion: "robotic",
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
  };
}

/**
 * An arch-gun's stats as a heavy weapon in normal missions, from the wiki's "Archgun
 * (Atmosphere)" entry: its main attack together with that attack's radial part, as the source
 * counts an arch-gun's own (https://wiki.warframe.com/w/Archgun, "Atmospheric").
 */
function heavyWeaponStats(raw: RawWeapon, wiki: WikiData, log: IssueLog): Weapon["atmosphere"] {
  const info = wikiEntry(
    wiki.atmosphere,
    wiki.atmosphereByName,
    raw.uniqueName,
    `${raw.name} (Atmosphere)`,
    true,
  );
  if (!info) {
    log.warn(
      "NO_HEAVY_WEAPON_STATS",
      `${raw.name}: the wiki has no heavy weapon (atmosphere) entry`,
    );
    return null;
  }
  const wikiAttacks = info.Attacks ?? [];
  const attacks = wikiAttacks.map((a) => wikiAttackOf(a, info.Name, log));
  const main = wikiAttacks[0];
  if (!main || !attacks[0]) {
    log.error("MISSING_FIELD", `${info.Name}: no attacks`);
    return null;
  }
  // The main attack and its radial part ("Normal Attack" and "Radial Attack", or "Charged
  // Shot" and "Charged Shot Radial Attack").
  const parts = [attacks[0]];
  for (const attack of attacks.slice(1)) {
    if (!/Radial Attack$/.test(attack.name)) break;
    parts.push(attack);
  }
  const damage: Damage = {};
  for (const part of parts) {
    for (const [type, amount] of Object.entries(part.damage)) {
      const key = type as DamageType;
      damage[key] = clean((damage[key] ?? 0) + (amount ?? 0));
    }
  }
  const total = Object.values(damage).reduce((sum, v) => sum + (v ?? 0), 0);
  return {
    className: info.Class,
    stats: {
      damage,
      totalDamage: clean(total),
      criticalChance: attacks[0].criticalChance,
      criticalMultiplier: attacks[0].criticalMultiplier,
      statusChance: attacks[0].statusChance,
      fireRate: attacks[0].fireRate,
      multishot: clean(main.Multishot ?? 1),
      magazineSize: info.Magazine === undefined ? null : Math.round(info.Magazine),
      reloadTime: info.Reload === undefined ? null : clean(info.Reload),
    },
    attacks,
  };
}

function wikiAttackOf(raw: WikiAttack, weapon: string, log: IssueLog): WeaponAttack {
  const damage = Object.fromEntries(
    Object.entries(raw.Damage).map(([type, amount]) => [type.toLowerCase(), amount]),
  );
  return {
    name: raw.AttackName,
    damage: damageOf(damage, `${weapon} / ${raw.AttackName}`, log),
    criticalChance: clean(raw.CritChance ?? 0),
    criticalMultiplier: clean(raw.CritMultiplier ?? 0),
    statusChance: clean(raw.StatusChance ?? 0),
    fireRate: clean(raw.FireRate ?? 1),
    shotType: raw.ShotType ?? null,
    chargeTime: null,
  };
}

/** The wiki's page for a title: "Smeeta Kavat" → https://wiki.warframe.com/w/Smeeta_Kavat. */
function wikiPage(title: string): string {
  return `https://wiki.warframe.com/w/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

/**
 * Beasts' claws. The source doesn't list them (they arrived with Update 37's companion
 * rework), so they come from the wiki's companion weapon table, with credit.
 */
function beastClaws(
  wiki: WikiData,
  log: IssueLog,
  excluded: { name: string; reason: string }[],
): Weapon[] {
  const claws: Weapon[] = [];
  for (const info of wiki.weapons.values()) {
    if (info.Slot !== "Beast") continue;
    if ((info.Users ?? []).some((u) => EXCLUDED_CLAW_USERS.has(u))) {
      excluded.push({ name: info.Name, reason: "Venari's claws (part of Khora's ability)" });
      continue;
    }
    const attacks = (info.Attacks ?? []).map((a) => wikiAttackOf(a, info.Name, log));
    const main = attacks[0];
    if (!main) {
      log.error("MISSING_FIELD", `Beast claws ${info.Name}: no attacks`);
      continue;
    }
    const total = Object.values(main.damage).reduce((sum, v) => sum + (v ?? 0), 0);
    claws.push({
      id: slugify(info.Name),
      name: info.Name,
      slot: "melee",
      type: "melee",
      classId: "beast-claws",
      className: "Beast Claws",
      familyName: info.Family ?? info.Name,
      description: "",
      masteryRequirement: info.Mastery ?? 0,
      maxRank: info.MaxRank ?? 30,
      // The posture slot is Penjaga (https://wiki.warframe.com/w/Kavat, Update 37 notes).
      polarities: { normal: [], exilus: null, stance: "penjaga" },
      compatibilityTags: [
        ...new Set((info.CompatibilityTags ?? []).map(normalizeTag).filter(Boolean)),
      ].sort(),
      trigger: null,
      stats: {
        damage: main.damage,
        totalDamage: clean(total),
        criticalChance: main.criticalChance,
        criticalMultiplier: main.criticalMultiplier,
        statusChance: main.statusChance,
        fireRate: main.fireRate,
        multishot: null,
        magazineSize: null,
        reloadTime: null,
      },
      melee: {
        range: 0,
        followThrough: null,
        blockingAngle: info.BlockAngle ?? null,
        comboDuration: null,
        heavyAttackDamage: null,
        windUp: null,
        slamAttack: null,
        heavySlamAttack: null,
        slideAttack: null,
      },
      attacks,
      atmosphere: null,
      companion: "beast",
      disposition: null,
      isPrime: false,
      vaulted: null,
      releaseDate: null,
      introducedIn: info.Introduced ? `Update ${info.Introduced}` : null,
      wikiUrl: wikiPage(info.Link ?? info.Name),
      source: { dataset: "warframe-wiki", uniqueName: info.InternalName },
    });
  }
  return claws;
}
