import {
  isArchSlot,
  isMeleeSlot,
  RIVEN_MOD_ID,
  weaponArcaneFits,
  weaponModFits,
  type BuildConfiguration,
  type DamageType,
  type Weapon,
  type WeaponArcane,
  type WeaponMod,
  type WeaponPart,
  type WeaponSlot,
} from "@cephalon-forge/shared";
import { isLikelySetMod } from "./effects";
import {
  asHeavyWeapon,
  EQUIPMENT_KINDS,
  hasBuiltInCatalyst,
  hasExilusSlot,
  hasStanceSlot,
  weaponArcaneSlots,
} from "./equipment";
import { modFamily } from "./families";
import {
  assembleModularWeapon,
  defaultWeaponParts,
  MODULAR_ARCANE_SLOT,
  type ModularWeaponResult,
} from "./modular-weapon";
import { countForma, type FormaCount } from "./forma";
import {
  auraBonus,
  modDrain,
  normalizeSlotPolarity,
  SETTABLE_POLARITIES,
  UMBRA,
  type DrainResult,
  type SlotRelation,
} from "./polarity";
import { checkRiven, rivenEffects } from "./riven";
import { RULES, type RuleKey } from "./rules/registry";
import type { ArcaneSlotResult, BuildIssue, EffectCoverage, RuleUsage } from "./types";
import { WEAPON_CALCULATION_VERSION } from "./version";
import { addElement, emptyBonuses, modDamage, type DamageBonuses } from "./weapon-damage";
import {
  COMBINED_ELEMENTS,
  PHYSICAL_TYPES,
  PRIMARY_ELEMENTS,
  weaponRankEffects,
  type CombinedElement,
  type PhysicalType,
  type PrimaryElement,
  type WeaponEffect,
  type WeaponStatId,
  type WeaponTextEffects,
} from "./weapon-effects";

/** Weapon data the engine needs, passed in like `EngineCatalog`. */
export interface WeaponCatalog {
  weapons: ReadonlyMap<string, Weapon>;
  weaponMods: ReadonlyMap<string, WeaponMod>;
  weaponArcanes: ReadonlyMap<string, WeaponArcane>;
  /** Kitgun and Zaw parts. */
  weaponParts: ReadonlyMap<string, WeaponPart>;
}

/**
 * Input for a weapon calculation. The configuration is the same shape as a Warframe's:
 * `orokinReactor` means the weapon's Orokin Catalyst, and `shards` must stay empty.
 */
export interface WeaponEngineInput {
  weaponId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
  /** Melee combo multiplier, 1 to 12, for heavy attacks, Blood Rush and Weeping Wounds. Default 1. */
  comboMultiplier?: number;
  /** The loadout's Warframe aura, already narrowed to what it does for this weapon (loadout.ts). */
  aura?: AuraWeaponEffects;
  /** An arch-gun used as a heavy weapon in normal missions: counts its heavy weapon stats. */
  heavyWeapon?: boolean;
}

/** What a Warframe aura adds to one weapon, such as Rifle Amp's damage on a rifle. */
export interface AuraWeaponEffects {
  id: string;
  name: string;
  effects: WeaponEffect[];
}

export const MAX_COMBO_MULTIPLIER = 12;

/** Melee numbers beyond the normal attack. Null parts mean the source doesn't give them. */
export interface MeleeNumbers {
  comboMultiplier: number;
  heavyAttack: {
    /** Per hit, before critical hits, at the combo multiplier. */
    damage: number;
    criticalChance: number;
    /** Critical hits averaged in. */
    averageHit: number;
    windUp: number | null;
  } | null;
  slam: number | null;
  heavySlam: number | null;
  slide: number | null;
  /** Share of damage each further enemy in one swing takes, and the total against 3 enemies. */
  followThrough: { value: number; threeEnemies: number } | null;
}

export type WeaponSlotKind = "stance" | "exilus" | "normal";

export interface WeaponSlotDefinition {
  slotId: string;
  kind: WeaponSlotKind;
  defaultPolarity: string | null;
}

export interface WeaponSlotResult extends WeaponSlotDefinition {
  polarity: string | null;
  modId: string | null;
  rank: number;
  /** Capacity used (positive) or added by a stance (negative). */
  drain: number;
  relation: SlotRelation | null;
}

/** Shown with every damage number: V0.6 has no enemies yet. */
export const DAMAGE_CONDITIONS = "No enemies, armour or conditions";

export interface WeaponStats {
  /** Per projectile (or per hit for melee), after mods. */
  damage: Partial<Record<DamageType, number>>;
  totalDamage: number;
  /** The arsenal's total line per projectile, which isn't rounded by type. */
  arsenalTotalDamage: number;
  criticalChance: number;
  criticalMultiplier: number;
  statusChance: number;
  /** Shots per second, or attack speed for melee. */
  fireRate: number;
  multishot: number | null;
  magazineSize: number | null;
  reloadTime: number | null;
  chargeTime: number | null;
  /** Melee range in metres. */
  range: number | null;
}

export interface WeaponStatLine {
  statId: keyof WeaponStats;
  label: string;
  base: number | null;
  value: number | null;
  unit: "number" | "percent" | "multiplier" | "perSecond" | "seconds" | "metres";
}

export interface WeaponDamageNumbers {
  /** Average damage of one shot (all projectiles) or one melee hit, critical hits averaged in. */
  averageShot: number;
  /** Shots per second after fire rate, charge time and the semi-automatic cap. Null for melee. */
  effectiveFireRate: number | null;
  burstDps: number | null;
  /** Burst counting reloads. Null without a magazine. */
  sustainedDps: number | null;
  /** Status effects applied per second. Null for melee. */
  statusPerSecond: number | null;
  conditions: typeof DAMAGE_CONDITIONS;
  /** What the numbers leave out for this weapon. */
  notes: string[];
}

export interface WeaponCalculationResult {
  valid: boolean;
  weaponId: string;
  equipment: WeaponSlot;
  capacity: {
    base: number;
    stanceBonus: number;
    maximum: number;
    used: number;
    remaining: number;
  };
  slots: WeaponSlotResult[];
  arcanes: ArcaneSlotResult[];
  forma: FormaCount;
  stats: WeaponStats;
  statLines: WeaponStatLine[];
  numbers: WeaponDamageNumbers;
  /** Heavy attack, slams and follow-through. Null for guns. */
  melee: MeleeNumbers | null;
  /** A Kitgun's or Zaw's parts. Null for other weapons. */
  modular: ModularWeaponResult | null;
  errors: BuildIssue[];
  warnings: BuildIssue[];
  coverage: EffectCoverage[];
  rules: RuleUsage[];
  calculationVersion: string;
}

const SEMI_AUTO_CAP = 10;

/**
 * Slot layout for a weapon: a melee stance slot (a beast's posture), the Exilus slot (not on
 * companion weapons), then 8 mod slots. Like
 * Warframes, the source lists pre-installed polarities without positions, so they fill the
 * first mod slots in source order.
 */
export function weaponSlotLayout(weapon: Weapon): WeaponSlotDefinition[] {
  const slots: WeaponSlotDefinition[] = [];
  if (hasStanceSlot(weapon)) {
    slots.push({
      slotId: "stance",
      kind: "stance",
      defaultPolarity: normalizeSlotPolarity(weapon.polarities.stance),
    });
  }
  if (hasExilusSlot(weapon)) {
    slots.push({
      slotId: "exilus",
      kind: "exilus",
      defaultPolarity: normalizeSlotPolarity(weapon.polarities.exilus),
    });
  }
  for (let i = 0; i < EQUIPMENT_KINDS[weapon.slot].normalSlots; i++) {
    slots.push({
      slotId: `mod-${i + 1}`,
      kind: "normal",
      defaultPolarity: normalizeSlotPolarity(weapon.polarities.normal[i]),
    });
  }
  return slots;
}

/** Why a mod can't go in a slot of this weapon, or null when it fits. */
export function weaponSlotProblem(
  mod: WeaponMod,
  slotKind: WeaponSlotKind,
  weapon: Weapon,
): BuildIssue | null {
  if (mod.sourceVariant === "pvp") {
    return { code: "CONCLAVE_ONLY", message: `${mod.name} is a Conclave (PvP) mod.` };
  }
  if (mod.compatibility.kind === "unresolved") {
    return {
      code: "UNRESOLVED_TARGET",
      message: `${mod.name} targets "${mod.compatibility.sourceTarget}", which isn't matched to any weapon yet.`,
    };
  }
  if (!weaponModFits(mod, weapon)) {
    return { code: "WRONG_WEAPON", message: `${mod.name} doesn't fit ${weapon.name}.` };
  }
  const isStance = mod.category === "stance";
  if (slotKind === "stance" && !isStance) {
    return { code: "INCOMPATIBLE_SLOT", message: `${mod.name} isn't a stance.` };
  }
  if (slotKind !== "stance" && isStance) {
    return {
      code: "INCOMPATIBLE_SLOT",
      message: `${mod.name} is a stance; it goes in the stance slot.`,
    };
  }
  if (slotKind === "exilus" && !mod.sourceFlags.isUtility) {
    return { code: "INCOMPATIBLE_SLOT", message: `${mod.name} isn't Exilus-compatible.` };
  }
  return null;
}

export function isWeaponModPickable(
  mod: WeaponMod,
  slotKind: WeaponSlotKind,
  weapon: Weapon,
): boolean {
  return weaponSlotProblem(mod, slotKind, weapon) === null;
}

/**
 * An empty configuration for a weapon: no mods, default polarities, no Catalyst. Kitguns and
 * Zaws start gilded, with their default parts.
 */
export function createWeaponConfiguration(weapon: Weapon): BuildConfiguration {
  const weaponParts = defaultWeaponParts(weapon);
  return {
    orokinReactor: hasBuiltInCatalyst(weapon),
    slots: weaponSlotLayout(weapon).map((s) => ({ slotId: s.slotId, modId: null, rank: 0 })),
    shards: [],
    arcanes: weaponArcaneSlots(weapon).map((slotId) => ({ slotId, arcaneId: null, rank: 0 })),
    ...(weaponParts ? { weaponParts } : {}),
  };
}

interface EquippedEffects extends WeaponTextEffects {
  kind: "mod" | "arcane" | "aura";
  id: string;
  name: string;
  slotId: string;
}

/** Stance drain uses the aura rules under the stance's own rule names. */
function stanceBonus(mod: WeaponMod, rank: number, polarity: string | null): DrainResult {
  const result = auraBonus(mod, rank, polarity);
  return {
    ...result,
    rules: result.rules.map((r): RuleKey => {
      if (r === "auraBonus") return "stanceBonus";
      if (r === "auraMismatch") return "stanceMismatch";
      return r;
    }),
  };
}

/** Validates a weapon configuration and calculates capacity, Forma, stats and damage. */
export function calculateWeaponBuild(
  input: WeaponEngineInput,
  catalog: WeaponCatalog,
): WeaponCalculationResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rulesUsed = new Set<RuleKey>([
    "weaponSlotLayout",
    "weaponCapacity",
    "capacityLimit",
    "weaponModEffectText",
  ]);

  const found = catalog.weapons.get(input.weaponId);
  if (!found) return unknownWeaponResult(input.weaponId);
  const config = input.configuration;
  const assembled = assembleModularWeapon(found, config, catalog.weaponParts, errors, rulesUsed);
  const weapon = input.heavyWeapon ? asHeavyWeapon(assembled.weapon) : assembled.weapon;
  if (input.heavyWeapon) rulesUsed.add("heavyWeaponStats");
  const layout = weaponSlotLayout(weapon);
  const layoutById = new Map(layout.map((s) => [s.slotId, s]));
  const configById = new Map<string, BuildConfiguration["slots"][number]>();
  for (const s of config.slots) {
    if (!layoutById.has(s.slotId)) {
      errors.push({
        code: "INVALID_SLOT",
        message: `Slot "${s.slotId}" doesn't exist on ${weapon.name}.`,
        slotId: s.slotId,
      });
    } else if (configById.has(s.slotId)) {
      errors.push({
        code: "DUPLICATE_SLOT",
        message: `Slot "${s.slotId}" is configured twice.`,
        slotId: s.slotId,
      });
    } else {
      configById.set(s.slotId, s);
    }
  }
  if (config.shards.some((s) => s.shardId)) {
    errors.push({ code: "NO_SHARD_SLOTS", message: "Weapons have no Archon Shard slots." });
  }

  let rivenPlaced = false;

  const families = new Map<string, WeaponMod>();
  const equipped: EquippedEffects[] = [];
  const slots: WeaponSlotResult[] = [];
  let used = 0;
  let stance = 0;

  for (const def of layout) {
    const cfg = configById.get(def.slotId);
    let polarity = def.defaultPolarity;
    if (cfg?.polarityOverride !== undefined) {
      const p = cfg.polarityOverride;
      if (!(SETTABLE_POLARITIES as readonly string[]).includes(p)) {
        errors.push({
          code: "INVALID_POLARITY",
          message: `"${p}" isn't a polarity Forma can apply.`,
          slotId: def.slotId,
        });
      } else if (
        p === UMBRA &&
        (def.kind !== "normal" || weapon.slot === "primary" || isArchSlot(weapon.slot))
      ) {
        errors.push({
          code: "INVALID_POLARITY",
          message:
            weapon.slot === "primary" || isArchSlot(weapon.slot)
              ? "Umbra Forma only goes on Warframes, secondary and melee weapons."
              : "Umbra Forma can't be applied to stance or Exilus slots.",
          slotId: def.slotId,
        });
      } else if (!assembled.gilded) {
        errors.push({
          code: "NOT_GILDED",
          message: `Gild ${weapon.name} before adding Forma.`,
          slotId: def.slotId,
        });
        rulesUsed.add("modularWeaponGilding");
      } else {
        polarity = p;
        rulesUsed.add("formaTypes");
      }
    }

    const result: WeaponSlotResult = {
      ...def,
      polarity,
      modId: null,
      rank: 0,
      drain: 0,
      relation: null,
    };
    slots.push(result);
    if (!cfg?.modId) continue;

    if (cfg.modId === RIVEN_MOD_ID) {
      const riven = config.riven;
      if (!riven) {
        errors.push({
          code: "UNKNOWN_MOD",
          message: "This slot holds a Riven, but the build has no Riven typed in.",
          slotId: def.slotId,
        });
        continue;
      }
      result.modId = RIVEN_MOD_ID;
      result.rank = riven.rank;
      if (weapon.companion || isArchSlot(weapon.slot)) {
        errors.push({
          code: "INCOMPATIBLE_SLOT",
          message: weapon.companion
            ? "Companion weapon Rivens aren't supported yet."
            : weapon.slot === "arch-gun"
              ? "Arch-gun Rivens aren't supported yet."
              : "Arch-melee weapons don't take Rivens.",
          slotId: def.slotId,
        });
        continue;
      }
      rulesUsed.add("rivenTraits").add("rivenValues");
      if (def.kind !== "normal") {
        errors.push({
          code: "INCOMPATIBLE_SLOT",
          message: "A Riven can't go in the Exilus or stance slot.",
          slotId: def.slotId,
        });
        continue;
      }
      if (rivenPlaced) {
        errors.push({
          code: "DUPLICATE_MOD",
          message: "A weapon takes one Riven.",
          slotId: def.slotId,
        });
        continue;
      }
      rivenPlaced = true;
      const check = checkRiven(riven, weapon, def.slotId);
      errors.push(...check.errors);
      warnings.push(...check.warnings);
      const drain = modDrain(
        { baseDrain: riven.drain - riven.rank, polarity: riven.polarity },
        riven.rank,
        polarity,
      );
      drain.rules.forEach((r) => rulesUsed.add(r));
      result.drain = drain.drain;
      result.relation = drain.relation;
      used += drain.drain;
      if (check.errors.length === 0) {
        equipped.push({
          kind: "mod",
          id: RIVEN_MOD_ID,
          name: `${weapon.familyName} Riven`,
          slotId: def.slotId,
          ...rivenEffects(riven, weapon),
        });
      }
      continue;
    }

    const mod = catalog.weaponMods.get(cfg.modId);
    if (!mod) {
      errors.push({
        code: "UNKNOWN_MOD",
        message: `Unknown mod "${cfg.modId}".`,
        slotId: def.slotId,
      });
      continue;
    }
    result.modId = mod.id;
    result.rank = cfg.rank;
    if (cfg.rank < 0 || cfg.rank > mod.maxRank) {
      errors.push({
        code: "INVALID_RANK",
        message: `${mod.name} ranks from 0 to ${mod.maxRank}.`,
        slotId: def.slotId,
      });
      continue;
    }
    const problem = weaponSlotProblem(mod, def.kind, weapon);
    if (problem) {
      errors.push({ ...problem, slotId: def.slotId });
      continue;
    }
    if (def.kind === "exilus") rulesUsed.add("exilusEligibility");

    rulesUsed.add("noDuplicates");
    const family = modFamily(mod);
    const sameFamily = families.get(family);
    const clash =
      sameFamily ??
      [...families.values()].find(
        (other) =>
          other.incompatibleModIds.includes(mod.id) || mod.incompatibleModIds.includes(other.id),
      );
    if (clash) {
      if (!sameFamily) rulesUsed.add("weaponIncompatibleMods");
      errors.push({
        code: "DUPLICATE_MOD",
        message: `${mod.name} can't be equipped with ${clash.name}.`,
        slotId: def.slotId,
      });
      continue;
    }
    families.set(family, mod);

    const drain =
      def.kind === "stance"
        ? stanceBonus(mod, cfg.rank, polarity)
        : modDrain(mod, cfg.rank, polarity);
    drain.rules.forEach((r) => rulesUsed.add(r));
    result.drain = drain.drain;
    result.relation = drain.relation;
    if (drain.drain < 0) stance += -drain.drain;
    else used += drain.drain;
    for (const r of drain.rules) {
      if (RULES[r].status === "unverified") {
        warnings.push({
          code: "UNVERIFIED_RULE",
          message: `${mod.name}: ${RULES[r].summary} (not confirmed by a source).`,
          slotId: def.slotId,
        });
      }
    }

    // Stances change combos, which the arsenal numbers don't include.
    if (mod.category !== "stance") {
      equipped.push({
        kind: "mod",
        id: mod.id,
        name: mod.name,
        slotId: def.slotId,
        ...weaponRankEffects(mod, cfg.rank, weapon.type),
      });
    }
  }

  const arcanes = resolveWeaponArcane(config, weapon, catalog, errors, equipped, {
    gilded: assembled.gilded,
    rules: rulesUsed,
  });
  if (input.aura && input.aura.effects.length > 0) {
    rulesUsed.add("auraWeaponBonus");
    equipped.push({
      kind: "aura",
      id: input.aura.id,
      name: input.aura.name,
      slotId: "aura",
      effects: input.aura.effects,
      notCounted: [],
    });
  }

  if (weapon.companion) rulesUsed.add("companionWeaponSlots");
  const catalyst = config.orokinReactor || hasBuiltInCatalyst(weapon);
  if (hasBuiltInCatalyst(weapon)) rulesUsed.add("beastClawsCatalyst");
  const base = weapon.maxRank * (catalyst ? 2 : 1);
  if (weapon.maxRank > 30) rulesUsed.add("overlevelCapacity");
  const maximum = base + stance;
  const remaining = maximum - used;
  if (remaining < 0) {
    errors.push({
      code: "CAPACITY_EXCEEDED",
      message: `Mods need ${used} capacity but only ${maximum} is available (${-remaining} over).`,
    });
  }

  const forma = countForma(
    layout.map((s) => s.defaultPolarity),
    slots.map((s) => s.polarity),
  );

  // Elements combine in slot order, top left to bottom right: mod slots first, then Exilus.
  const order = (slotId: string) =>
    slotId.startsWith("mod-") ? Number(slotId.slice(4)) : slotId === "exilus" ? 9 : 10;
  const sources = [...equipped].sort((a, b) => order(a.slotId) - order(b.slotId));
  const combo = Math.min(MAX_COMBO_MULTIPLIER, Math.max(1, Math.floor(input.comboMultiplier ?? 1)));
  const calc = calculateWeaponStats(weapon, sources, rulesUsed, combo);

  if (calc.notCountedCount > 0) {
    warnings.push({
      code: "EFFECTS_NOT_CALCULATED",
      message: `${calc.notCountedCount} effect${calc.notCountedCount === 1 ? " isn't" : "s aren't"} counted (conditional or not an arsenal stat). See effect coverage.`,
    });
  }
  for (const s of sources) {
    if (s.kind === "mod" && isLikelySetMod({ name: s.name })) {
      rulesUsed.add("modSetBonuses");
      warnings.push({
        code: "SET_BONUS_NOT_CALCULATED",
        message: `${s.name} belongs to a mod set; its set bonus isn't calculated.`,
      });
    }
  }
  if (/^(Kuva|Tenet|Coda) /.test(weapon.name)) {
    warnings.push({
      code: "PROGENITOR_BONUS_NOT_COUNTED",
      message: `${weapon.name}'s extra element from its Lich, Sister or Coda isn't in the data, so it isn't counted.`,
    });
  }

  return {
    valid: errors.length === 0,
    weaponId: weapon.id,
    equipment: weapon.slot,
    capacity: { base, stanceBonus: stance, maximum, used, remaining },
    slots,
    arcanes,
    forma,
    stats: calc.stats,
    statLines: calc.lines,
    numbers: calc.numbers,
    melee: calc.melee,
    modular: assembled.modular,
    errors,
    warnings: dedupe(warnings),
    coverage: calc.coverage,
    rules: [...rulesUsed].map((key) => ({
      ruleId: RULES[key].id,
      summary: RULES[key].summary,
      status: RULES[key].status,
    })),
    calculationVersion: WEAPON_CALCULATION_VERSION,
  };
}

function resolveWeaponArcane(
  config: BuildConfiguration,
  weapon: Weapon,
  catalog: WeaponCatalog,
  errors: BuildIssue[],
  equipped: EquippedEffects[],
  modular: { gilded: boolean; rules: Set<RuleKey> },
): ArcaneSlotResult[] {
  const byId = new Map<string, BuildConfiguration["arcanes"][number]>();
  const arcaneSlots = weaponArcaneSlots(weapon);
  for (const a of config.arcanes) {
    if (!arcaneSlots.includes(a.slotId)) {
      errors.push({
        code: "INVALID_SLOT",
        message: `Arcane slot "${a.slotId}" doesn't exist on ${weapon.name}.`,
        slotId: a.slotId,
      });
    } else if (byId.has(a.slotId)) {
      errors.push({
        code: "DUPLICATE_SLOT",
        message: `Slot "${a.slotId}" is configured twice.`,
        slotId: a.slotId,
      });
    } else {
      byId.set(a.slotId, a);
    }
  }
  return arcaneSlots.map((slotId): ArcaneSlotResult => {
    const cfg = byId.get(slotId);
    if (!cfg?.arcaneId) return { slotId, arcaneId: null, rank: 0 };
    const result = { slotId, arcaneId: cfg.arcaneId, rank: cfg.rank };
    const arcane = catalog.weaponArcanes.get(cfg.arcaneId);
    if (!arcane) {
      errors.push({ code: "UNKNOWN_ARCANE", message: `Unknown arcane "${cfg.arcaneId}".`, slotId });
    } else if (cfg.rank < 0 || cfg.rank > arcane.maxRank) {
      errors.push({
        code: "INVALID_RANK",
        message: `${arcane.name} ranks from 0 to ${arcane.maxRank}.`,
        slotId,
      });
    } else if (!weaponArcaneFits(arcane, weapon)) {
      errors.push({
        code: "WRONG_WEAPON",
        message: `${arcane.name} doesn't fit ${weapon.name}.`,
        slotId,
      });
    } else if ((slotId === MODULAR_ARCANE_SLOT) !== Boolean(arcane.modular)) {
      modular.rules.add("modularWeaponGilding");
      errors.push({
        code: "INCOMPATIBLE_SLOT",
        message:
          slotId === MODULAR_ARCANE_SLOT
            ? `Only ${weapon.modular?.kind === "zaw" ? "Zaw" : "Kitgun"} arcanes go in this slot.`
            : `${arcane.name} goes in ${weapon.name}'s own arcane slot.`,
        slotId,
      });
    } else if (arcane.modular && !modular.gilded) {
      modular.rules.add("modularWeaponGilding");
      errors.push({
        code: "NOT_GILDED",
        message: `Gild ${weapon.name} before adding ${arcane.name}.`,
        slotId,
      });
    } else {
      equipped.push({
        kind: "arcane",
        id: arcane.id,
        name: arcane.name,
        slotId,
        ...weaponRankEffects(arcane, cfg.rank, weapon.type),
      });
    }
    return result;
  });
}

/** The main attack's charge time: the attack matching the arsenal's damage, else the longest. */
function mainChargeTime(weapon: Weapon): number | null {
  if (weapon.trigger !== "Charge") return null;
  const charged = weapon.attacks.filter(
    (a) => a.chargeTime !== null && !/Incarnon|Uncharged|Partial/i.test(a.name),
  );
  const total = (d: Weapon["stats"]["damage"]) =>
    Object.values(d).reduce((sum, v) => sum + (v ?? 0), 0);
  const match = charged.find((a) => Math.abs(total(a.damage) - weapon.stats.totalDamage) < 0.01);
  if (match) return match.chargeTime;
  const times = charged.map((a) => a.chargeTime!);
  return times.length ? Math.max(...times) : null;
}

interface StatsCalculation {
  stats: WeaponStats;
  lines: WeaponStatLine[];
  numbers: WeaponDamageNumbers;
  melee: MeleeNumbers | null;
  coverage: EffectCoverage[];
  notCountedCount: number;
}

function calculateWeaponStats(
  weapon: Weapon,
  sources: EquippedEffects[],
  rules: Set<RuleKey>,
  combo: number,
): StatsCalculation {
  /** Extra critical chance heavy attacks get from "x2 for Heavy Attacks" mods. */
  let heavyCritical = 0;
  const bonus = new Map<WeaponStatId, number>();
  const damageBonuses: DamageBonuses = emptyBonuses();
  const coverage: EffectCoverage[] = [];
  let notCountedCount = 0;

  for (const s of sources) {
    const from = { sourceKind: s.kind, sourceId: s.id, sourceName: s.name, slotId: s.slotId };
    for (const e of s.effects) {
      if (e.kind === "stat") {
        bonus.set(e.stat, (bonus.get(e.stat) ?? 0) + e.value);
        if (e.stat === "fireRate" && /for Bows/.test(e.text)) rules.add("bowFireRate");
        if (e.heavyFactor) {
          heavyCritical += e.value * (e.heavyFactor - 1);
          rules.add("heavyCriticalChance");
        }
      } else if ((PHYSICAL_TYPES as readonly string[]).includes(e.type)) {
        const t = e.type as PhysicalType;
        damageBonuses.physical[t] = (damageBonuses.physical[t] ?? 0) + e.value;
        rules.add("physicalDamageMods");
      } else if ((PRIMARY_ELEMENTS as readonly string[]).includes(e.type)) {
        addElement(damageBonuses, e.type as PrimaryElement, e.value);
        rules.add("elementalDamageMods").add("elementOrder");
      } else if ((COMBINED_ELEMENTS as readonly string[]).includes(e.type)) {
        const t = e.type as CombinedElement;
        damageBonuses.combined[t] = (damageBonuses.combined[t] ?? 0) + e.value;
        rules.add("elementalDamageMods");
      }
      coverage.push({
        effectId: `${s.id}:${e.kind === "stat" ? e.stat : e.type}`,
        ...from,
        text: e.text,
        implementation: "implemented",
        verification:
          e.kind === "stat" && ["magazine", "windUpSpeed", "slamDamage"].includes(e.stat)
            ? "unverified"
            : "verified",
      });
    }
    for (const n of s.notCounted) {
      notCountedCount++;
      coverage.push({
        effectId: `${s.id}:not-counted`,
        ...from,
        text: n.text,
        reason: n.reason,
        implementation: "not_implemented",
        verification: "unverified",
      });
    }
  }

  const b = (stat: WeaponStatId) => bonus.get(stat) ?? 0;
  damageBonuses.damage = b("damage");
  if (damageBonuses.damage) rules.add("baseDamageMods");
  const ownElement = PRIMARY_ELEMENTS.some((t) => weapon.stats.damage[t]);
  if (ownElement) rules.add("elementOrder");
  rules.add("damageQuantization").add("weaponStatScaling").add("averageCritical");

  const base = weapon.stats;
  const melee = isMeleeSlot(weapon.slot);
  const modded = modDamage(base.damage, damageBonuses);
  const scale = (value: number, stat: WeaponStatId) => value * Math.max(0, 1 + b(stat));

  // Blood Rush and Weeping Wounds grow with the combo multiplier (nothing at 1×).
  const comboCritical = b("comboCriticalChance") * (combo - 1);
  const comboStatus = b("comboStatusChance") * (combo - 1);
  if (b("comboCriticalChance") || b("comboStatusChance")) rules.add("comboScaling");
  const criticalChance = base.criticalChance * Math.max(0, 1 + b("criticalChance") + comboCritical);
  const criticalMultiplier = scale(base.criticalMultiplier, "criticalMultiplier");
  const statusChance = base.statusChance * Math.max(0, 1 + b("statusChance") + comboStatus);
  let fireRate = scale(base.fireRate, "fireRate");
  const notes: string[] = [];
  if (weapon.trigger === "Semi" && fireRate > SEMI_AUTO_CAP) {
    fireRate = SEMI_AUTO_CAP;
    rules.add("semiAutoCap");
    notes.push("Fire rate is capped at 10 shots a second for semi-automatic weapons.");
  }
  const multishot = melee ? null : scale(base.multishot ?? 1, "multishot");

  let magazineSize: number | null = null;
  if (base.magazineSize !== null && !melee) {
    rules.add("magazineRounding");
    magazineSize =
      weapon.type === "bow"
        ? base.magazineSize
        : Math.max(1, Math.round(scale(base.magazineSize, "magazine")));
  }
  let reloadTime: number | null = null;
  if (base.reloadTime !== null && !melee) {
    rules.add("reloadTime");
    const speed = 1 + b("reloadSpeed");
    reloadTime = speed > 0 ? base.reloadTime / speed : null;
  }
  const baseCharge = mainChargeTime(weapon);
  const fireRateFactor = Math.max(0, 1 + b("fireRate"));
  const chargeTime = baseCharge !== null && fireRateFactor > 0 ? baseCharge / fireRateFactor : null;
  const range = melee && weapon.melee ? weapon.melee.range + b("range") : null;

  const averageCritical = 1 + criticalChance * (criticalMultiplier - 1);
  const averageShot = modded.total * (multishot ?? 1) * averageCritical;
  let effectiveFireRate: number | null = null;
  let burstDps: number | null = null;
  let sustainedDps: number | null = null;
  let statusPerSecond: number | null = null;

  let meleeNumbers: MeleeNumbers | null = null;
  if (melee) {
    notes.push(
      weapon.slot === "arch-melee"
        ? "Arch-melee has no stances; damage per second depends on its attack chain, which isn't in the data."
        : "Melee damage per second depends on the stance's combos, which aren't in the data yet.",
    );
    rules.add("comboNormalAttacks");
    meleeNumbers = calculateMelee(weapon, {
      combo,
      modded,
      damageBonus: b("damage"),
      heavyBonus: b("heavyDamage"),
      slamBonus: b("slamDamage"),
      windUpSpeed: b("windUpSpeed"),
      heavyCriticalChance:
        base.criticalChance * Math.max(0, 1 + b("criticalChance") + heavyCritical + comboCritical),
      criticalMultiplier,
      rules,
    });
  } else if (fireRate > 0) {
    effectiveFireRate = fireRate;
    if (chargeTime !== null) {
      rules.add("chargeFireRate");
      effectiveFireRate = 1 / (chargeTime + 1 / fireRate);
    }
    rules.add("burstDps").add("statusPerSecond");
    burstDps = averageShot * effectiveFireRate;
    statusPerSecond = statusChance * (multishot ?? 1) * effectiveFireRate;
    if (magazineSize !== null && reloadTime !== null) {
      rules.add("sustainedDps");
      sustainedDps = burstDps * (magazineSize / (effectiveFireRate * reloadTime + magazineSize));
    }
  }
  if (weapon.attacks.some((a) => /Incarnon/i.test(a.name))) {
    notes.push("The Incarnon form's attacks aren't included.");
  }
  if (weapon.trigger === "Burst") {
    notes.push(
      "Burst weapons use the fire rate the data gives; the delay between bursts isn't modelled.",
    );
  }

  const stats: WeaponStats = {
    damage: roundRecord(modded.damage),
    totalDamage: round(modded.total),
    arsenalTotalDamage: round(modded.arsenalTotal),
    criticalChance: round(criticalChance),
    criticalMultiplier: round(criticalMultiplier),
    statusChance: round(statusChance),
    fireRate: round(fireRate),
    multishot: multishot === null ? null : round(multishot),
    magazineSize,
    reloadTime: reloadTime === null ? null : round(reloadTime),
    chargeTime: chargeTime === null ? null : round(chargeTime),
    range: range === null ? null : round(range),
  };

  const lines: WeaponStatLine[] = [
    {
      // The arsenal's number; `stats.damage` holds what hits deal after the game's rounding.
      statId: "arsenalTotalDamage",
      label: "Damage",
      base: base.totalDamage,
      value: stats.arsenalTotalDamage,
      unit: "number",
    },
    {
      statId: "criticalChance",
      label: "Critical chance",
      base: base.criticalChance,
      value: stats.criticalChance,
      unit: "percent",
    },
    {
      statId: "criticalMultiplier",
      label: "Critical multiplier",
      base: base.criticalMultiplier,
      value: stats.criticalMultiplier,
      unit: "multiplier",
    },
    {
      statId: "statusChance",
      label: "Status chance",
      base: base.statusChance,
      value: stats.statusChance,
      unit: "percent",
    },
    {
      statId: "fireRate",
      label: melee ? "Attack speed" : "Fire rate",
      base: base.fireRate,
      value: stats.fireRate,
      unit: "perSecond",
    },
  ];
  if (stats.multishot !== null) {
    lines.push({
      statId: "multishot",
      label: "Multishot",
      base: base.multishot ?? 1,
      value: stats.multishot,
      unit: "number",
    });
  }
  if (stats.magazineSize !== null) {
    lines.push({
      statId: "magazineSize",
      label: "Magazine",
      base: base.magazineSize,
      value: stats.magazineSize,
      unit: "number",
    });
  }
  if (stats.reloadTime !== null) {
    lines.push({
      statId: "reloadTime",
      label: "Reload",
      base: base.reloadTime,
      value: stats.reloadTime,
      unit: "seconds",
    });
  }
  if (stats.chargeTime !== null) {
    lines.push({
      statId: "chargeTime",
      label: "Charge time",
      base: baseCharge,
      value: stats.chargeTime,
      unit: "seconds",
    });
  }
  if (stats.range !== null) {
    lines.push({
      statId: "range",
      label: "Range",
      base: weapon.melee?.range ?? null,
      value: stats.range,
      unit: "metres",
    });
  }

  return {
    stats,
    lines,
    numbers: {
      averageShot: round(averageShot),
      effectiveFireRate: effectiveFireRate === null ? null : round(effectiveFireRate),
      burstDps: burstDps === null ? null : round(burstDps),
      sustainedDps: sustainedDps === null ? null : round(sustainedDps),
      statusPerSecond: statusPerSecond === null ? null : round(statusPerSecond),
      conditions: DAMAGE_CONDITIONS,
      notes,
    },
    melee: meleeNumbers,
    coverage,
    notCountedCount,
  };
}

/** Heavy attack, slams, slide and follow-through (wiki: Melee). */
function calculateMelee(
  weapon: Weapon,
  m: {
    combo: number;
    modded: ReturnType<typeof modDamage>;
    damageBonus: number;
    heavyBonus: number;
    slamBonus: number;
    windUpSpeed: number;
    heavyCriticalChance: number;
    criticalMultiplier: number;
    rules: Set<RuleKey>;
  },
): MeleeNumbers {
  const data = weapon.melee;
  const baseTotal = weapon.stats.totalDamage;
  const damageFactor = Math.max(0, 1 + m.damageBonus);
  // The normal attack's damage before damage mods, so heavy-only damage can be added to them.
  // Like the wiki's formula and the arsenal, heavy attacks aren't rounded by damage type.
  const beforeDamageMods = damageFactor > 0 ? m.modded.arsenalTotal / damageFactor : 0;
  const heavyFactor = Math.max(0, 1 + m.damageBonus + m.heavyBonus);
  if (m.heavyBonus) m.rules.add("heavyOnlyDamage");
  // Slams and slides scale like the arsenal's damage line (elements and damage mods).
  const scaleLike = baseTotal > 0 ? m.modded.arsenalTotal / baseTotal : 0;
  const slamFactor = Math.max(0, 1 + m.slamBonus);

  let heavyAttack: MeleeNumbers["heavyAttack"] = null;
  if (data?.heavyAttackDamage && baseTotal > 0) {
    m.rules.add("heavyAttackDamage");
    const classMultiplier = data.heavyAttackDamage / baseTotal;
    const damage = beforeDamageMods * heavyFactor * classMultiplier * m.combo;
    let windUp: number | null = null;
    if (data.windUp !== null) {
      m.rules.add("windUp");
      const speed = 1 + m.windUpSpeed;
      windUp = speed > 0 ? data.windUp / speed : null;
    }
    heavyAttack = {
      damage: round(damage),
      criticalChance: round(m.heavyCriticalChance),
      averageHit: round(damage * (1 + m.heavyCriticalChance * (m.criticalMultiplier - 1))),
      windUp: windUp === null ? null : round(windUp),
    };
  }

  const slamRule = () => m.rules.add("slamDamage");
  const slam = data?.slamAttack ? (slamRule(), data.slamAttack * scaleLike * slamFactor) : null;
  const heavySlam = data?.heavySlamAttack
    ? (slamRule(),
      data.heavySlamAttack *
        scaleLike *
        (damageFactor > 0 ? heavyFactor / damageFactor : 0) *
        slamFactor *
        m.combo)
    : null;
  const slide = data?.slideAttack ? (slamRule(), data.slideAttack * scaleLike) : null;

  let followThrough: MeleeNumbers["followThrough"] = null;
  if (data?.followThrough !== null && data?.followThrough !== undefined) {
    m.rules.add("followThrough");
    const ft = data.followThrough;
    followThrough = { value: ft, threeEnemies: round(1 + ft + ft * ft) };
  }

  return {
    comboMultiplier: m.combo,
    heavyAttack,
    slam: slam === null ? null : round(slam),
    heavySlam: heavySlam === null ? null : round(heavySlam),
    slide: slide === null ? null : round(slide),
    followThrough,
  };
}

function unknownWeaponResult(weaponId: string): WeaponCalculationResult {
  return {
    valid: false,
    weaponId,
    equipment: "primary",
    capacity: { base: 0, stanceBonus: 0, maximum: 0, used: 0, remaining: 0 },
    slots: [],
    arcanes: [],
    forma: { forma: 0, "umbra-forma": 0, "omni-forma": 0, total: 0 },
    stats: {
      damage: {},
      totalDamage: 0,
      arsenalTotalDamage: 0,
      criticalChance: 0,
      criticalMultiplier: 0,
      statusChance: 0,
      fireRate: 0,
      multishot: null,
      magazineSize: null,
      reloadTime: null,
      chargeTime: null,
      range: null,
    },
    statLines: [],
    numbers: {
      averageShot: 0,
      effectiveFireRate: null,
      burstDps: null,
      sustainedDps: null,
      statusPerSecond: null,
      conditions: DAMAGE_CONDITIONS,
      notes: [],
    },
    melee: null,
    modular: null,
    errors: [{ code: "UNKNOWN_WEAPON", message: `Unknown weapon "${weaponId}".` }],
    warnings: [],
    coverage: [],
    rules: [],
    calculationVersion: WEAPON_CALCULATION_VERSION,
  };
}

function round(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function roundRecord<K extends string>(r: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const [k, v] of Object.entries(r) as [K, number][]) out[k] = round(v);
  return out;
}

function dedupe(issues: BuildIssue[]): BuildIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.code}|${i.slotId ?? ""}|${i.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
