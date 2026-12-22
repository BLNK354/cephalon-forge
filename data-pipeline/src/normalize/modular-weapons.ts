/**
 * Kitguns and Zaws, built from the hand-written parts in authored/modular-weapons.ts.
 *
 * Each Kitgun Chamber gives two weapons, one per slot ("Catchmoon (Secondary)", "Catchmoon
 * (Primary)"), and each Zaw Strike two, one per hand ("Balla (Dagger)", "Balla (Staff)"):
 * the slot or the hands set the class, so mods, stances, Rivens and the rest work as for
 * any weapon. The grip, and the loader or link, are picked in the build. A weapon's stats are
 * those of its default parts.
 *
 * The source lists the Zaw parts (Melee.json, type "Zaw Component") without stats; those
 * records are checked against the authored ones both ways. It has no Kitgun parts at all.
 */
import {
  DAMAGE_TYPES,
  modularStats,
  type Damage,
  type DamageType,
  type KitgunMagazineTier,
  type ModularWeapon,
  type Weapon,
  type WeaponPart,
  type ZawHands,
} from "@cephalon-forge/shared";
import {
  DEFAULT_PARTS,
  KITGUN_CHAMBERS,
  KITGUN_GRIPS,
  KITGUN_LOADERS,
  ZAW_CLASSES,
  ZAW_GRIPS,
  ZAW_LINKS,
  ZAW_STRIKES,
  type AuthoredChamber,
} from "../authored/modular-weapons";
import { derivedWeaponTags, normalizeTag } from "../authored/weapon-mod-groups";
import { WIKI_SOURCE } from "../config";
import type { IssueLog } from "../issues";
import type { RawWeapon } from "../raw-schemas";
import { slugify } from "../text";

const ZAW_COMPONENT = "Zaw Component";
/** The wiki's triggers, as the source writes them. */
const TRIGGER: Record<string, string> = {
  "Semi-Auto": "Semi",
  Auto: "Auto",
  Held: "Held",
  Charge: "Charge",
};
const GUN_TYPE: Record<string, Weapon["type"]> = {
  Pistol: "pistol",
  Rifle: "rifle",
  Shotgun: "shotgun",
  Launcher: "launcher",
};
const MODULAR_DATA = "Module:Modular/data";

const wikiUrl = (page: string) => `https://wiki.warframe.com/w/${page.replace(/ /g, "_")}`;
/** The wiki's disposition multiplier as dots (Riven Mods page, "Disposition"). */
const dispositionDots = (d: number) =>
  d < 0.7 ? 1 : d < 0.9 ? 2 : d <= 1.1 ? 3 : d <= 1.3 ? 4 : 5;
/** The source writes "Ekwana Ii Jai" for "Ekwana II Jai". */
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function damageOf(table: Record<string, number>): Damage {
  const known = new Set<string>(DAMAGE_TYPES);
  const damage: Damage = {};
  for (const [type, amount] of Object.entries(table)) {
    const key = type.toLowerCase();
    if (!known.has(key)) throw new Error(`modular-weapons.ts: unknown damage type "${type}"`);
    if (amount) damage[key as DamageType] = amount;
  }
  return damage;
}

export function normalizeModularWeapons(
  raws: RawWeapon[],
  otherWeapons: Weapon[],
  dataset: string,
  log: IssueLog,
): { weapons: Weapon[]; parts: WeaponPart[] } {
  const zawRecords = raws.filter((r) => r.type === ZAW_COMPONENT && !r.excludeFromCodex);
  const parts = [...kitgunParts(), ...zawParts(zawRecords, dataset, log)];
  const partById = new Map(parts.map((p) => [p.id, p]));
  const stanceTags = stanceTagsByClass(otherWeapons);

  const weapons: Weapon[] = [];
  for (const chamber of KITGUN_CHAMBERS) {
    const weapon = kitgunWeapon(chamber, partById);
    if (weapon) weapons.push(weapon);
    else log.error("MODULAR_STATS", `${chamber.name} (${chamber.slot}): default parts don't fit`);
  }
  for (const [name, strike] of Object.entries(ZAW_STRIKES)) {
    const record = zawRecords.find((r) => sameName(r.name, name) && /\/Tips?\//.test(r.uniqueName));
    if (!record && zawRecords.length) {
      log.error(
        "UNAUTHORED_PART",
        `modular-weapons.ts lists the Strike ${name}, which the source doesn't have`,
      );
    }
    for (const hands of ["one-handed", "two-handed"] as const) {
      const weapon = zawWeapon(name, strike, hands, record, dataset, stanceTags, partById, log);
      if (weapon) weapons.push(weapon);
    }
  }
  for (const r of zawRecords.filter((r) => /\/Tips?\//.test(r.uniqueName))) {
    if (!Object.keys(ZAW_STRIKES).some((n) => sameName(n, r.name))) {
      log.error(
        "UNAUTHORED_PART",
        `${r.name} (${r.uniqueName}) has no stats in modular-weapons.ts`,
      );
    }
  }
  return { weapons, parts };
}

function kitgunParts(): WeaponPart[] {
  const parts: WeaponPart[] = [];
  const none = { hands: null, damage: 0, speed: 0, magazineTier: null, reloadTime: null };
  for (const slot of ["secondary", "primary"] as const) {
    for (const name of KITGUN_GRIPS[slot]) {
      parts.push({
        id: slugify(name),
        name,
        modular: "kitgun",
        part: "grip",
        slot,
        ...none,
        criticalChance: 0,
        criticalMultiplier: 0,
        statusChance: 0,
        wikiUrl: wikiUrl(name),
        source: { dataset: WIKI_SOURCE.dataset, uniqueName: `${MODULAR_DATA}#Kitgun/Grip/${name}` },
      });
    }
  }
  for (const [name, l] of Object.entries(KITGUN_LOADERS)) {
    parts.push({
      id: slugify(name),
      name,
      modular: "kitgun",
      part: "loader",
      slot: null,
      hands: null,
      damage: 0,
      speed: 0,
      criticalChance: l.criticalChance,
      criticalMultiplier: l.criticalMultiplier,
      statusChance: l.statusChance,
      magazineTier: l.magazine,
      reloadTime: l.reloadTime,
      wikiUrl: wikiUrl(name),
      source: { dataset: WIKI_SOURCE.dataset, uniqueName: `${MODULAR_DATA}#Kitgun/Loader/${name}` },
    });
  }
  return parts;
}

function zawParts(records: RawWeapon[], dataset: string, log: IssueLog): WeaponPart[] {
  const parts: WeaponPart[] = [];
  const authored = [
    ...Object.entries(ZAW_GRIPS).map(([name, g]) => ({
      name,
      folder: /\/Handles?\//,
      part: {
        part: "grip" as const,
        hands: (g.twoHanded ? "two-handed" : "one-handed") as ZawHands,
        damage: g.damage,
        speed: g.speed,
        criticalChance: 0,
        statusChance: 0,
      },
    })),
    ...Object.entries(ZAW_LINKS).map(([name, l]) => ({
      name,
      folder: /\/Balance\//,
      part: { part: "link" as const, hands: null, ...l },
    })),
  ];
  for (const a of authored) {
    const record = records.find((r) => sameName(r.name, a.name) && a.folder.test(r.uniqueName));
    if (!record && records.length) {
      log.error(
        "UNAUTHORED_PART",
        `modular-weapons.ts lists ${a.name}, which the source doesn't have`,
      );
    }
    parts.push({
      id: slugify(a.name),
      name: a.name,
      modular: "zaw",
      slot: null,
      criticalMultiplier: 0,
      magazineTier: null,
      reloadTime: null,
      ...a.part,
      wikiUrl: wikiUrl(a.name),
      source: record
        ? { dataset, uniqueName: record.uniqueName }
        : {
            dataset: WIKI_SOURCE.dataset,
            uniqueName: `${MODULAR_DATA}#Zaw/${a.part.part}/${a.name}`,
          },
    });
  }
  for (const r of records.filter((r) => /\/(Handles?|Balance)\//.test(r.uniqueName))) {
    if (!authored.some((a) => sameName(a.name, r.name))) {
      log.error(
        "UNAUTHORED_PART",
        `${r.name} (${r.uniqueName}) has no stats in modular-weapons.ts`,
      );
    }
  }
  return parts;
}

/** The stance tag most weapons of each melee class carry ("Dagger" → DAGGERS_STANCE). */
function stanceTagsByClass(weapons: Weapon[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const w of weapons) {
    if (w.slot !== "melee" || w.companion) continue;
    for (const tag of w.compatibilityTags.filter((t) => t.endsWith("_STANCE"))) {
      const byTag = counts.get(w.className) ?? new Map<string, number>();
      byTag.set(tag, (byTag.get(tag) ?? 0) + 1);
      counts.set(w.className, byTag);
    }
  }
  return new Map(
    [...counts].map(([cls, byTag]) => [cls, [...byTag].sort((a, b) => b[1] - a[1])[0]![0]]),
  );
}

function kitgunWeapon(chamber: AuthoredChamber, partById: Map<string, WeaponPart>): Weapon | null {
  const grips = KITGUN_GRIPS[chamber.slot];
  const byGrip = <T>(f: (grip: string) => T) =>
    Object.fromEntries(grips.map((g) => [slugify(g), f(g)]));
  const modular: ModularWeapon = {
    kind: "kitgun",
    chamber: slugify(chamber.name),
    damageByGrip: byGrip((g) => damageOf(chamber.damage[g]!)),
    fireRateByGrip: byGrip((g) =>
      typeof chamber.fireRate === "number" ? chamber.fireRate : chamber.fireRate[g]!,
    ),
    rangeByGrip: chamber.range ? byGrip((g) => chamber.range![g]!) : null,
    magazineByTier: chamber.magazine as Record<KitgunMagazineTier, number>,
    criticalChance: chamber.criticalChance,
    criticalMultiplier: chamber.criticalMultiplier,
    statusChance: chamber.statusChance,
    defaultParts: {
      grip: slugify(DEFAULT_PARTS.kitgun[chamber.slot]),
      loader: slugify(DEFAULT_PARTS.kitgun.loader),
    },
  };
  const slotName = chamber.slot === "primary" ? "Primary" : "Secondary";
  const trigger = TRIGGER[chamber.trigger] ?? chamber.trigger;
  const blank = {
    damage: {},
    totalDamage: 0,
    criticalChance: 0,
    criticalMultiplier: 0,
    statusChance: 0,
    fireRate: 0,
    multishot: chamber.multishot,
    magazineSize: null,
    reloadTime: null,
  };
  const stats = modularStats(modular, blank, {
    grip: partById.get(modular.defaultParts.grip),
    loader: partById.get(modular.defaultParts.loader!),
  });
  if (!stats) return null;
  return {
    id: slugify(`${chamber.name} ${slotName}`),
    name: `${chamber.name} (${slotName})`,
    slot: chamber.slot,
    type: GUN_TYPE[chamber.className]!,
    classId: slugify(chamber.className),
    className: chamber.className,
    familyName: chamber.name,
    description: `Kitgun built on the ${chamber.name} Chamber.`,
    masteryRequirement: 0,
    maxRank: 30,
    polarities: { normal: [], exilus: chamber.exilusPolarity, stance: null },
    compatibilityTags: [
      ...new Set([
        ...chamber.compatibilityTags.map(normalizeTag),
        ...derivedWeaponTags({ trigger, className: chamber.className }),
      ]),
    ].sort(),
    trigger,
    stats,
    melee: null,
    attacks: [
      {
        name: "Normal Attack",
        damage: stats.damage,
        criticalChance: stats.criticalChance,
        criticalMultiplier: stats.criticalMultiplier,
        statusChance: stats.statusChance,
        fireRate: stats.fireRate,
        shotType: chamber.shotType,
        chargeTime: null,
      },
    ],
    atmosphere: null,
    companion: null,
    modular,
    disposition: dispositionDots(chamber.disposition),
    isPrime: false,
    vaulted: null,
    releaseDate: null,
    introducedIn: `Update ${chamber.introduced}`,
    wikiUrl: wikiUrl(chamber.name),
    source: { dataset: WIKI_SOURCE.dataset, uniqueName: `${chamber.internalName}#${chamber.slot}` },
  };
}

function zawWeapon(
  name: string,
  strike: (typeof ZAW_STRIKES)[string],
  hands: ZawHands,
  record: RawWeapon | undefined,
  dataset: string,
  stanceTags: Map<string, string>,
  partById: Map<string, WeaponPart>,
  log: IssueLog,
): Weapon | null {
  const className = hands === "two-handed" ? strike.twoHanded : strike.oneHanded;
  const cls = ZAW_CLASSES[className];
  if (!cls) {
    log.error("MODULAR_STATS", `${name}: class "${className}" missing from ZAW_CLASSES`);
    return null;
  }
  const stanceTag = stanceTags.get(className);
  if (!stanceTag) log.warn("NO_STANCE", `${name} (${className}): no stance tag for that class`);
  const modular: ModularWeapon = {
    kind: "zaw",
    strike: slugify(name),
    hands,
    damage: damageOf(strike.damage),
    speed: strike.speed,
    criticalChance: strike.criticalChance,
    criticalMultiplier: strike.criticalMultiplier,
    statusChance: strike.statusChance,
    damageFactor: hands === "two-handed" ? strike.twoHandedFactor : 1,
    defaultParts: {
      grip: slugify(
        hands === "two-handed" ? DEFAULT_PARTS.zaw.twoHanded : DEFAULT_PARTS.zaw.oneHanded,
      ),
      link: slugify(DEFAULT_PARTS.zaw.link),
    },
  };
  const blank = {
    damage: {},
    totalDamage: 0,
    criticalChance: 0,
    criticalMultiplier: 0,
    statusChance: 0,
    fireRate: 0,
    multishot: null,
    magazineSize: null,
    reloadTime: null,
  };
  const stats = modularStats(modular, blank, {
    grip: partById.get(modular.defaultParts.grip),
    link: partById.get(modular.defaultParts.link!),
  });
  if (!stats) {
    log.error("MODULAR_STATS", `${name} (${className}): default parts don't fit`);
    return null;
  }
  const uniqueName = record?.uniqueName ?? `${MODULAR_DATA}#Zaw/Strike/${name}`;
  return {
    id: slugify(`${name} ${className}`),
    name: `${name} (${className})`,
    slot: "melee",
    type: "melee",
    classId: slugify(className),
    className,
    familyName: name,
    description: `${hands === "two-handed" ? "Two" : "One"}-handed Zaw built on the ${name} Strike.`,
    masteryRequirement: 0,
    maxRank: 30,
    polarities: { normal: [], exilus: null, stance: cls.stance },
    compatibilityTags: stanceTag ? [stanceTag] : [],
    trigger: null,
    stats,
    // The wiki has no heavy attack, slam or slide numbers for Zaws, so those aren't shown.
    melee: {
      range: cls.range,
      followThrough: null,
      blockingAngle: null,
      comboDuration: null,
      heavyAttackDamage: null,
      windUp: null,
      slamAttack: null,
      heavySlamAttack: null,
      slideAttack: null,
    },
    attacks: [],
    atmosphere: null,
    companion: null,
    modular,
    disposition:
      record?.disposition && record.disposition >= 1 && record.disposition <= 5
        ? Math.round(record.disposition)
        : 4,
    isPrime: false,
    vaulted: null,
    releaseDate: record?.releaseDate ?? null,
    introducedIn: record?.introduced?.name ?? null,
    wikiUrl: wikiUrl(name),
    source: {
      dataset: record ? dataset : WIKI_SOURCE.dataset,
      uniqueName: `${uniqueName}#${hands}`,
    },
  };
}
