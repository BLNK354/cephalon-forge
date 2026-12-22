import type {
  Archwing,
  BuildConfiguration,
  Companion,
  DamageType,
  Mod,
  Weapon,
} from "@cephalon-forge/shared";
import { calculateBuild } from "./calculate";
import type { ArchwingCatalog, NecramechCatalog } from "./archwing";
import { calculateCompanionBuild, type CompanionCatalog } from "./companion";
import type { EngineCatalog } from "./types";
import {
  calculateWeaponBuild,
  type AuraWeaponEffects,
  type WeaponCatalog,
  type WeaponDamageNumbers,
} from "./weapon";
import type { WeaponEffect } from "./weapon-effects";

/*
 * How a loadout's pieces work together (V0.6, step 12): what the Warframe's aura adds to each
 * weapon, and notes about the whole loadout. Notes are facts with their reason, not scores.
 */

export type LoadoutWeaponSlot =
  "primary" | "secondary" | "melee" | "companionWeapon" | "heavyWeapon" | "archGun" | "archMelee";

/** Which kind of weapon each loadout weapon slot takes. */
export function loadoutSlotTakes(slot: LoadoutWeaponSlot, weapon: Weapon): boolean {
  switch (slot) {
    case "heavyWeapon":
    case "archGun":
      return weapon.slot === "arch-gun";
    case "archMelee":
      return weapon.slot === "arch-melee";
    case "companionWeapon":
      return Boolean(weapon.companion);
    default:
      return !weapon.companion && weapon.slot === slot;
  }
}

const NUMBER = String.raw`\+?(\d+(?:\.\d+)?)`;
const AURA_DAMAGE = new RegExp(
  `^Squad receives ${NUMBER}% (Rifle|Pistol|Shotgun|Sniper Rifle|Melee) Damage$`,
  "i",
);
const AURA_STATUS = new RegExp(`^Squad receives ${NUMBER}% Status Chance$`, "i");

/** Which weapons each damage aura reaches (rule auraWeaponBonus). */
function auraReaches(kind: string, weapon: Weapon): boolean {
  switch (kind.toLowerCase()) {
    case "rifle":
      // Rifle Amp: rifles, bows, sniper rifles and launchers; not shotguns.
      return (
        weapon.slot === "primary" && ["rifle", "bow", "sniper", "launcher"].includes(weapon.type)
      );
    case "pistol":
      return weapon.slot === "secondary";
    case "shotgun":
      return weapon.slot === "primary" && weapon.type === "shotgun";
    case "sniper rifle":
      return weapon.type === "sniper";
    case "melee":
      return weapon.slot === "melee";
    default:
      return false;
  }
}

/**
 * What an aura mod at a rank adds to a weapon, as weapon effects: nothing for companion
 * weapons, and nothing an aura only does for other weapons.
 */
export function auraWeaponEffects(
  aura: Pick<Mod, "id" | "name" | "rankDescriptions">,
  rank: number,
  weapon: Weapon,
): AuraWeaponEffects {
  const effects: WeaponEffect[] = [];
  if (!weapon.companion) {
    for (const line of aura.rankDescriptions?.[rank] ?? []) {
      const text = line.trim();
      const damage = AURA_DAMAGE.exec(text);
      if (damage && auraReaches(damage[2]!, weapon)) {
        effects.push({ kind: "stat", stat: "damage", value: Number(damage[1]) / 100, text });
      }
      const status = AURA_STATUS.exec(text);
      if (status) {
        effects.push({ kind: "stat", stat: "statusChance", value: Number(status[1]) / 100, text });
      }
    }
  }
  return { id: aura.id, name: aura.name, effects };
}

/** Whether a companion can carry a weapon: a beast its own claws, a Hound Hound weapons… */
export function companionCanCarry(companion: Companion, weapon: Weapon): boolean {
  if (companion.class === "beast") return weapon.id === companion.weaponId;
  if (weapon.companion !== "robotic") return false;
  const houndWeapon = weapon.compatibilityTags.includes("HOUND_WEAPON");
  return companion.modular === "hound" ? houndWeapon : !houndWeapon;
}

export interface LoadoutInput {
  gameDataVersion: string;
  warframe?: { warframeId: string; configuration: BuildConfiguration };
  weapons: { slot: LoadoutWeaponSlot; weaponId: string; configuration: BuildConfiguration }[];
  companion?: { companionId: string; configuration: BuildConfiguration };
  archwing?: { archwingId: string; configuration: BuildConfiguration };
  necramech?: { necramechId: string; configuration: BuildConfiguration };
}

export interface LoadoutCatalogs {
  engine: EngineCatalog;
  weapon: WeaponCatalog;
  companion: CompanionCatalog;
  archwing: ArchwingCatalog;
  necramech: NecramechCatalog;
}

export type WeaponLean = "critical" | "status" | "both" | "neither";

export interface LoadoutWeaponSummary {
  slot: LoadoutWeaponSlot;
  weaponId: string;
  weaponName: string;
  /** Lines of the aura that count for this weapon, e.g. "Squad receives +27% Rifle Damage". */
  auraEffects: string[];
  without: WeaponDamageNumbers;
  with: WeaponDamageNumbers;
  criticalChance: number;
  statusChance: number;
  lean: WeaponLean;
  /** Damage types making up at least DAMAGE_SHARE of a hit, largest first. */
  damageTypes: DamageType[];
}

export interface LoadoutNote {
  id: string;
  text: string;
  reason: string;
}

export interface LoadoutSummary {
  auras: { id: string; name: string; rank: number }[];
  weapons: LoadoutWeaponSummary[];
  notes: LoadoutNote[];
}

/** A weapon "leans on" critical hits or status from this chance per shot, after mods. */
export const LEAN_THRESHOLD = 0.25;
/** Damage types below this share of a hit don't count as dealt. */
export const DAMAGE_SHARE = 0.05;

const DAMAGE_TYPE_NAMES: Record<string, string> = {
  impact: "Impact",
  puncture: "Puncture",
  slash: "Slash",
  heat: "Heat",
  cold: "Cold",
  electricity: "Electricity",
  toxin: "Toxin",
  blast: "Blast",
  radiation: "Radiation",
  gas: "Gas",
  magnetic: "Magnetic",
  viral: "Viral",
  corrosive: "Corrosive",
};

const percent = (v: number) => `${Math.round(v * 1000) / 10}%`;

function leanOf(critical: number, status: number): WeaponLean {
  const c = critical >= LEAN_THRESHOLD;
  const s = status >= LEAN_THRESHOLD;
  return c && s ? "both" : c ? "critical" : s ? "status" : "neither";
}

const LEAN_TEXT: Record<WeaponLean, string> = {
  critical: "leans on critical hits",
  status: "leans on status effects",
  both: "leans on both critical hits and status effects",
  neither: "leans on neither critical hits nor status effects",
};

/** Sentinel attack precepts: without one, a sentinel's weapon doesn't attack (Assault Mode page). */
const SENTINEL_ATTACK_PRECEPTS = ["assault-mode", "thumper", "revenge"];
/** Companion mod text that only does something with the companion's weapon. */
const NEEDS_COMPANION_WEAPON = /Sentinel Weapon Mods|Moa's weapon|from Companion weapons/i;

/** Weapon numbers with and without the aura, notes about the whole loadout. */
export function summarizeLoadout(input: LoadoutInput, catalogs: LoadoutCatalogs): LoadoutSummary {
  const notes: LoadoutNote[] = [];
  const version = input.gameDataVersion;

  // The Warframe's aura (Jade has two aura slots).
  const auras: { mod: Mod; rank: number }[] = [];
  if (input.warframe) {
    const result = calculateBuild({ ...input.warframe, gameDataVersion: version }, catalogs.engine);
    for (const s of result.slots) {
      if (s.kind !== "aura" || !s.modId) continue;
      const mod = catalogs.engine.mods.get(s.modId);
      if (mod) auras.push({ mod, rank: s.rank });
    }
  }

  const weapons: LoadoutWeaponSummary[] = [];
  const carried: Weapon[] = [];
  for (const w of input.weapons) {
    const weapon = catalogs.weapon.weapons.get(w.weaponId);
    if (!weapon) continue;
    carried.push(weapon);
    // In the heavy weapon slot an arch-gun counts its heavy weapon stats (rule heavyWeaponStats).
    const base = {
      weaponId: weapon.id,
      gameDataVersion: version,
      configuration: w.configuration,
      ...(w.slot === "heavyWeapon" ? { heavyWeapon: true } : {}),
    };
    const effects = auras.flatMap((a) => auraWeaponEffects(a.mod, a.rank, weapon).effects);
    const aura: AuraWeaponEffects | undefined =
      effects.length > 0
        ? {
            id: auras.map((a) => a.mod.id).join("+"),
            name: auras.map((a) => a.mod.name).join(" + "),
            effects,
          }
        : undefined;
    const without = calculateWeaponBuild(base, catalogs.weapon);
    const withAura = aura ? calculateWeaponBuild({ ...base, aura }, catalogs.weapon) : without;
    const stats = withAura.stats;
    const total = Object.values(stats.damage).reduce((a, b) => a + (b ?? 0), 0);
    const damageTypes = (Object.entries(stats.damage) as [DamageType, number][])
      .filter(([, v]) => total > 0 && v / total >= DAMAGE_SHARE)
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t);
    const lean = leanOf(stats.criticalChance, stats.statusChance);
    weapons.push({
      slot: w.slot,
      weaponId: weapon.id,
      weaponName: weapon.name,
      auraEffects: effects.map((e) => e.text),
      without: without.numbers,
      with: withAura.numbers,
      criticalChance: stats.criticalChance,
      statusChance: stats.statusChance,
      lean,
      damageTypes,
    });
    notes.push({
      id: `lean-${w.slot}`,
      text: `${weapon.name} ${LEAN_TEXT[lean]}.`,
      reason: `With its mods it has ${percent(stats.criticalChance)} critical chance and ${percent(stats.statusChance)} status chance per shot; this site counts ${percent(LEAN_THRESHOLD)} or more as leaning on it.`,
    });
  }

  // Damage types no weapon deals.
  const normalWeapons = weapons.filter((w) =>
    (["primary", "secondary", "melee"] as LoadoutWeaponSlot[]).includes(w.slot),
  );
  if (normalWeapons.length > 0) {
    const dealt = new Set(normalWeapons.flatMap((w) => w.damageTypes));
    const missing = Object.keys(DAMAGE_TYPE_NAMES).filter((t) => !dealt.has(t as DamageType));
    if (missing.length > 0) {
      notes.push({
        id: "damage-types",
        text: `No weapon deals ${missing.map((t) => DAMAGE_TYPE_NAMES[t]).join(", ")}.`,
        reason: `Counted from the primary, secondary and melee damage after mods; a type under ${percent(DAMAGE_SHARE)} of a hit doesn't count.`,
      });
    }
  }

  // Auras that do nothing in this loadout.
  for (const { mod, rank } of auras) {
    const damageLine = (mod.rankDescriptions?.[rank] ?? []).find((l) => AURA_DAMAGE.test(l.trim()));
    if (damageLine && !carried.some((w) => auraWeaponEffects(mod, rank, w).effects.length > 0)) {
      notes.push({
        id: `aura-unused-${mod.id}`,
        text: `${mod.name} raises no weapon in this loadout.`,
        reason: `"${damageLine.trim()}", and none of the loadout's weapons is that kind.`,
      });
    }
    if (!input.companion && /Companion/i.test((mod.rankDescriptions?.[rank] ?? []).join(" "))) {
      notes.push({
        id: `aura-companion-${mod.id}`,
        text: `${mod.name} helps companions, but the loadout has none.`,
        reason: `Its effect: "${(mod.rankDescriptions?.[rank] ?? []).join(" ")}".`,
      });
    }
  }

  // The companion and its weapon.
  const companionWeapon = input.weapons.find((w) => w.slot === "companionWeapon");
  const weaponOfCompanion = companionWeapon
    ? catalogs.weapon.weapons.get(companionWeapon.weaponId)
    : undefined;
  const companion = input.companion
    ? catalogs.companion.companions.get(input.companion.companionId)
    : undefined;
  if (weaponOfCompanion && !input.companion) {
    notes.push({
      id: "weapon-without-companion",
      text: `${weaponOfCompanion.name} is in the loadout without a companion to carry it.`,
      reason: "The companion slot is empty.",
    });
  }
  if (companion && input.companion) {
    if (weaponOfCompanion && !companionCanCarry(companion, weaponOfCompanion)) {
      notes.push({
        id: "weapon-mismatch",
        text: `${companion.name} can't carry ${weaponOfCompanion.name}.`,
        reason:
          companion.class === "beast"
            ? "Beasts only use their own claws."
            : companion.modular === "hound"
              ? "Hounds only carry Hound weapons."
              : "Sentinels and MOAs carry robotic weapons, not claws or Hound weapons.",
      });
    }
    const result = calculateCompanionBuild(
      { ...input.companion, gameDataVersion: version },
      catalogs.companion,
    );
    const equipped = result.slots.flatMap((s) => {
      const mod = s.modId ? catalogs.companion.companionMods.get(s.modId) : undefined;
      return mod ? [{ mod, rank: s.rank }] : [];
    });
    if (!weaponOfCompanion && companion.class === "robotic" && !companion.weaponId) {
      for (const { mod, rank } of equipped) {
        const text = (mod.rankDescriptions?.[rank] ?? []).join(" ");
        if (mod.id === "assault-mode" || NEEDS_COMPANION_WEAPON.test(text)) {
          notes.push({
            id: `needs-weapon-${mod.id}`,
            text: `${mod.name} needs a companion weapon, and the loadout has none.`,
            reason:
              mod.id === "assault-mode"
                ? "Assault Mode makes the sentinel attack with its weapon."
                : `Its effect: "${text}".`,
          });
        }
      }
    }
    if (
      weaponOfCompanion &&
      companion.type === "Sentinel" &&
      !equipped.some((e) => SENTINEL_ATTACK_PRECEPTS.includes(e.mod.id))
    ) {
      notes.push({
        id: "sentinel-no-attack",
        text: `${companion.name}'s ${weaponOfCompanion.name} won't attack.`,
        reason:
          "Without Assault Mode (or its own attack precept), a sentinel's weapon doesn't attack.",
      });
    }
  }

  // Archwing missions: the Archwing and the arch weapons it carries.
  const archwing: Archwing | undefined = input.archwing
    ? catalogs.archwing.archwings.get(input.archwing.archwingId)
    : undefined;
  const archWeapons = input.weapons
    .filter((w) => w.slot === "archGun" || w.slot === "archMelee")
    .flatMap((w) => catalogs.weapon.weapons.get(w.weaponId) ?? []);
  if (!archwing && archWeapons.length > 0) {
    notes.push({
      id: "arch-weapons-without-archwing",
      text: `${archWeapons.map((w) => w.name).join(" and ")} ${archWeapons.length === 1 ? "is" : "are"} only used with an Archwing, and the loadout has none.`,
      reason:
        "The Archwing slot is empty. An arch-gun used in normal missions goes in the heavy weapon slot.",
    });
  }
  if (archwing && archWeapons.length === 0) {
    notes.push({
      id: "archwing-without-weapons",
      text: `${archwing.name} has no arch-gun or arch-melee in the loadout.`,
      reason: "The arch-gun and arch-melee slots are empty.",
    });
  }

  // A Necramech fights with the heavy weapon: the arch-gun it carries.
  const necramech = input.necramech
    ? catalogs.necramech.necramechs.get(input.necramech.necramechId)
    : undefined;
  if (necramech && !input.weapons.some((w) => w.slot === "heavyWeapon")) {
    notes.push({
      id: "necramech-without-gun",
      text: `${necramech.name} has no arch-gun in the loadout.`,
      reason:
        "A Necramech fires the arch-gun in the heavy weapon slot (with its heavy weapon numbers); that slot is empty.",
    });
  }

  return {
    auras: auras.map((a) => ({ id: a.mod.id, name: a.mod.name, rank: a.rank })),
    weapons,
    notes,
  };
}
