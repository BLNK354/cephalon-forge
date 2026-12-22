import {
  PLEXUS_ABILITY_TYPES,
  RAILJACK_COMPONENT_KINDS,
  RAILJACK_COMPONENT_STATS,
  type BuildConfiguration,
  type DamageType,
  type PlexusAbilityType,
  type PlexusMod,
  type Railjack,
  type RailjackArmament,
  type RailjackComponent,
  type RailjackComponentKind,
  type RailjackSetup,
} from "@cephalon-forge/shared";
import { countForma, type FormaCount } from "./forma";
import {
  auraBonus,
  modDrain,
  normalizeSlotPolarity,
  SETTABLE_POLARITIES,
  type SlotRelation,
} from "./polarity";
import { RULES, type RuleKey } from "./rules/registry";
import type { BuildIssue, RuleUsage } from "./types";
import { RAILJACK_CALCULATION_VERSION } from "./version";

/*
 * Railjack builds (V0.6 step 18). The build is the Plexus (integrated, aura, Battle and Tactical
 * mods), the four components with the stats the player rolled, and the armaments. There's no
 * build maker: most Plexus mods are conditional, and components are random rolls.
 */

export type PlexusSlotGroup = "integrated" | "aura" | "battle" | "tactical";

export interface PlexusSlotDefinition {
  slotId: string;
  group: PlexusSlotGroup;
  /** Battle and Tactical slots: the type of mod they take. */
  abilityType: PlexusAbilityType | null;
  /** The polarity the Plexus comes with. */
  defaultPolarity: string | null;
  label: string;
}

/** The Plexus comes with these, on slots the wiki doesn't name: the builder uses the first three. */
const PLEXUS_DEFAULT_SLOTS = ["mod-1", "mod-2", "mod-3"];

const TYPE_LABEL: Record<PlexusAbilityType, string> = {
  defensive: "Defensive",
  offensive: "Offensive",
  super: "Super",
};

/** Every Plexus slot, in order: 8 integrated, the aura, then Battle and Tactical. */
export function plexusSlotLayout(
  railjack: Pick<Railjack, "plexusPolarities">,
): PlexusSlotDefinition[] {
  const integrated = Array.from({ length: 8 }, (_, i): PlexusSlotDefinition => {
    const slotId = `mod-${i + 1}`;
    const at = PLEXUS_DEFAULT_SLOTS.indexOf(slotId);
    return {
      slotId,
      group: "integrated",
      abilityType: null,
      defaultPolarity: at >= 0 ? (railjack.plexusPolarities[at] ?? null) : null,
      label: `Integrated ${i + 1}`,
    };
  });
  const ability = (group: "battle" | "tactical") =>
    PLEXUS_ABILITY_TYPES.map((type): PlexusSlotDefinition => ({
      slotId: `${group}-${type}`,
      group,
      abilityType: type,
      defaultPolarity: null,
      label: `${group === "battle" ? "Battle" : "Tactical"} (${TYPE_LABEL[type]})`,
    }));
  return [
    ...integrated,
    { slotId: "aura", group: "aura", abilityType: null, defaultPolarity: null, label: "Aura" },
    ...ability("battle"),
    ...ability("tactical"),
  ];
}

/** Rank 30 Plexus capacity with its built-in Orokin Reactor. */
export const PLEXUS_CAPACITY = 60;

export interface RailjackCatalog {
  railjacks: ReadonlyMap<string, Railjack>;
  mods: ReadonlyMap<string, PlexusMod>;
  components: ReadonlyMap<string, RailjackComponent>;
  armaments: ReadonlyMap<string, RailjackArmament>;
}

export interface RailjackEngineInput {
  /** Always "railjack": there's one. */
  railjackId: string;
  configuration: BuildConfiguration;
}

/** What the counted integrated mods add, as fractions (+75% = 0.75; Ripload's −42% = −0.42). */
export interface PlexusBonuses {
  turretDamage: number;
  turretCriticalChance: number;
  turretCriticalDamage: number;
  speed: number;
  boost: number;
  hullAndArmor: number;
  shieldsAndRecharge: number;
  forgeCapacity: number;
  ordnanceDamage: number;
  ordnanceMunitions: number;
  ordnanceReload: number;
  artilleryDamage: number;
}

const BONUS_LINES: [RegExp, keyof PlexusBonuses][] = [
  [/^Turret Damage$/i, "turretDamage"],
  [/^Turret Critical Chance$/i, "turretCriticalChance"],
  [/^Turret Critical Damage$/i, "turretCriticalDamage"],
  [/^Railjack Speed$/i, "speed"],
  [/^Railjack Boost Speed$/i, "boost"],
  [/^Hull and Armor$/i, "hullAndArmor"],
  [/^Max Shields and Shield Recharge$/i, "shieldsAndRecharge"],
  [/^Forge Capacity$/i, "forgeCapacity"],
  [/^Ordnance Damage$/i, "ordnanceDamage"],
  [/^Maximum Ordnance Munitions$/i, "ordnanceMunitions"],
  [/^Ordnance Reload Time$/i, "ordnanceReload"],
  [/^Forward Artillery Damage$/i, "artilleryDamage"],
];

export function emptyPlexusBonuses(): PlexusBonuses {
  return {
    turretDamage: 0,
    turretCriticalChance: 0,
    turretCriticalDamage: 0,
    speed: 0,
    boost: 0,
    hullAndArmor: 0,
    shieldsAndRecharge: 0,
    forgeCapacity: 0,
    ordnanceDamage: 0,
    ordnanceMunitions: 0,
    ordnanceReload: 0,
    artilleryDamage: 0,
  };
}

/**
 * One line of a Plexus mod's text, read as a bonus: only "+X% Stat" with nothing after it, so
 * "+15% Turret Damage while 100% Hull" and "x1.27 Turret Damage vs Corpus" aren't counted.
 */
export function parsePlexusLine(line: string): { stat: keyof PlexusBonuses; value: number } | null {
  const m = line.trim().match(/^([+-]\d+(?:\.\d+)?)% (.+)$/);
  if (!m) return null;
  for (const [pattern, stat] of BONUS_LINES) {
    if (pattern.test(m[2]!)) return { stat, value: Number(m[1]) / 100 };
  }
  return null;
}

export interface PlexusModLine {
  text: string;
  counted: boolean;
}

export interface PlexusSlotResult extends PlexusSlotDefinition {
  mod: PlexusMod | null;
  rank: number;
  polarity: string | null;
  /** Integrated mods: capacity used. The aura: capacity added, as a negative number. */
  drain: number;
  relation: SlotRelation | null;
  lines: PlexusModLine[];
}

export interface RailjackComponentResult {
  kind: RailjackComponentKind;
  component: RailjackComponent;
  /** The stats used, by name: the typed-in roll, kept inside its range. */
  values: Record<string, number>;
}

export interface RailjackStats {
  hull: number;
  armor: number;
  /** Hull × (1 + armor ÷ 300). */
  effectiveHull: number;
  shields: number;
  /** Shield points a second. */
  shieldRecharge: number;
  /** Seconds before shields recharge. */
  shieldRechargeDelay: number;
  /** m/s. */
  speed: number;
  boostMultiplier: number;
  boostSpeed: number;
  forgeCapacity: number;
  /** Battle ability stats, as fractions (1 = 100%). */
  abilityStrength: number;
  abilityDuration: number;
  abilityRange: number;
}

export interface RailjackArmamentResult {
  role: "pilot" | "gunner" | "ordnance" | "artillery";
  armament: RailjackArmament;
  damage: Partial<Record<DamageType, number>>;
  /** Per hit, before critical hits. */
  hit: number;
  multishot: number;
  criticalChance: number;
  criticalMultiplier: number;
  statusChance: number;
  /** Every hit of one shot, averaged over critical hits. */
  averageShot: number;
  /** Shots a second (1 ÷ charge time for the Tunguska Cannon). */
  shotsPerSecond: number;
  /** Turrets: per second while firing, before heat. Null for ordnance and artillery. */
  dps: number | null;
  ammo: number | null;
  reloadTime: number | null;
}

export interface RailjackResult {
  valid: boolean;
  errors: BuildIssue[];
  warnings: BuildIssue[];
  railjack: Railjack;
  slots: PlexusSlotResult[];
  capacity: { total: number; used: number; remaining: number };
  forma: FormaCount;
  components: RailjackComponentResult[];
  bonuses: PlexusBonuses;
  stats: RailjackStats;
  armaments: RailjackArmamentResult[];
  rules: RuleUsage[];
  calculationVersion: string;
}

/** Each component kind's Mk 0 part: what a Railjack has before any is installed. */
function stockComponent(
  kind: RailjackComponentKind,
  catalog: RailjackCatalog,
): RailjackComponent | undefined {
  return [...catalog.components.values()].find(
    (c) => c.kind === kind && c.mark === 0 && c.house === "sigma",
  );
}

/** A component's stats at the middle of each range (fixed stats for Sigma parts). */
export function componentDefaults(component: RailjackComponent): number[] {
  return RAILJACK_COMPONENT_STATS[component.kind].map((stat) => {
    const range = component.stats[stat];
    return range ? Number(((range.min + range.max) / 2).toFixed(2)) : 0;
  });
}

/** A new Railjack build: Mk 0 components, no armaments chosen, the Plexus empty. */
export function createRailjackConfiguration(
  railjack: Railjack,
  catalog: RailjackCatalog,
): BuildConfiguration {
  const choice = (kind: RailjackComponentKind) => {
    const component = stockComponent(kind, catalog);
    return {
      componentId: component?.id ?? "",
      values: component ? componentDefaults(component) : [],
    };
  };
  return {
    orokinReactor: true,
    slots: plexusSlotLayout(railjack).map((s) => ({ slotId: s.slotId, modId: null, rank: 0 })),
    shards: [],
    arcanes: [],
    railjack: {
      components: {
        shieldArray: choice("shieldArray"),
        engines: choice("engines"),
        plating: choice("plating"),
        reactor: choice("reactor"),
      },
      armaments: { pilot: null, gunner: null, ordnance: null },
    },
  };
}

/** Whether a Plexus mod can go in a slot. */
export function plexusModFits(mod: PlexusMod, slot: PlexusSlotDefinition): boolean {
  if (mod.group !== slot.group) return false;
  return slot.abilityType === null || mod.abilityType === slot.abilityType;
}

const GROUP_LABEL: Record<PlexusSlotGroup, string> = {
  integrated: "an integrated",
  aura: "an aura",
  battle: "a Battle",
  tactical: "a Tactical",
};

/** How a component stat reads in a message, and whether it's a fraction shown as a percent. */
const STAT_WORDS: Record<string, { words: string; percent: boolean }> = {
  shieldCapacity: { words: "shield capacity", percent: false },
  shieldRecharge: { words: "shield recharge", percent: true },
  shieldRechargeDelayReduction: { words: "recharge delay reduction", percent: false },
  engineSpeed: { words: "speed", percent: false },
  engineBoost: { words: "boost", percent: false },
  hull: { words: "hull", percent: false },
  armor: { words: "armor", percent: false },
  abilityStrength: { words: "ability strength", percent: true },
  abilityDuration: { words: "ability duration", percent: true },
  abilityRange: { words: "ability range", percent: true },
};

function statRange(name: string, range: { min: number; max: number }): string {
  const { words, percent } = STAT_WORDS[name] ?? { words: name, percent: false };
  const show = (n: number) => (percent ? `${Math.round(n * 1000) / 10}%` : String(n));
  return `${words} rolls between ${show(range.min)} and ${show(range.max)}`;
}

function componentResult(
  kind: RailjackComponentKind,
  choice: RailjackSetup["components"][RailjackComponentKind] | undefined,
  catalog: RailjackCatalog,
  errors: BuildIssue[],
): RailjackComponentResult {
  const stock = stockComponent(kind, catalog)!;
  let component = choice ? catalog.components.get(choice.componentId) : undefined;
  if (choice && !component) {
    errors.push({
      code: "UNKNOWN_COMPONENT",
      message: `Unknown component "${choice.componentId}".`,
    });
  } else if (component && component.kind !== kind) {
    errors.push({ code: "WRONG_COMPONENT", message: `${component.name} isn't a ${kind}.` });
    component = undefined;
  }
  component ??= stock;
  const names = RAILJACK_COMPONENT_STATS[kind];
  const given = choice?.values ?? [];
  const defaults = componentDefaults(component);
  const values: Record<string, number> = {};
  names.forEach((name, i) => {
    const range = component.stats[name] ?? { min: 0, max: 0 };
    const typed = given[i];
    if (typed === undefined) {
      values[name] = defaults[i]!;
      return;
    }
    // A little room for rounding: the game shows some stats to one decimal.
    const slack = Math.max(0.005, range.max * 0.001);
    if (typed < range.min - slack || typed > range.max + slack) {
      errors.push({
        code: "COMPONENT_RANGE",
        message: `${component.name}: ${statRange(name, range)}.`,
      });
    }
    values[name] = Math.min(range.max, Math.max(range.min, typed));
  });
  if (given.length > names.length) {
    errors.push({
      code: "COMPONENT_RANGE",
      message: `${component.name} has ${names.length} stats.`,
    });
  }
  return { kind, component, values };
}

function armamentResult(
  role: RailjackArmamentResult["role"],
  armament: RailjackArmament,
  bonuses: PlexusBonuses,
): RailjackArmamentResult {
  const turret = armament.slot === "turret";
  const scale =
    1 +
    (turret
      ? bonuses.turretDamage
      : armament.slot === "ordnance"
        ? bonuses.ordnanceDamage
        : bonuses.artilleryDamage);
  const damage: Partial<Record<DamageType, number>> = {};
  for (const [type, value] of Object.entries(armament.damage) as [DamageType, number][]) {
    damage[type] = value * scale;
  }
  const hit = Object.values(damage).reduce((s, v) => s + (v ?? 0), 0);
  const criticalChance = armament.criticalChance * (turret ? 1 + bonuses.turretCriticalChance : 1);
  const criticalMultiplier =
    armament.criticalMultiplier * (turret ? 1 + bonuses.turretCriticalDamage : 1);
  const averageShot = hit * armament.multishot * (1 + criticalChance * (criticalMultiplier - 1));
  const shotsPerSecond = armament.chargeTime ? 1 / armament.chargeTime : armament.fireRate;
  const ordnance = armament.slot === "ordnance";
  return {
    role,
    armament,
    damage,
    hit,
    multishot: armament.multishot,
    criticalChance,
    criticalMultiplier,
    statusChance: armament.statusChance,
    averageShot,
    shotsPerSecond,
    dps: turret ? averageShot * shotsPerSecond : null,
    ammo:
      armament.ammo === null
        ? null
        : ordnance
          ? Math.floor(armament.ammo * (1 + bonuses.ordnanceMunitions))
          : armament.ammo,
    reloadTime:
      armament.reloadTime === null
        ? null
        : ordnance
          ? armament.reloadTime * Math.max(0, 1 + bonuses.ordnanceReload)
          : armament.reloadTime,
  };
}

const ARMAMENT_ROLES: {
  role: "pilot" | "gunner" | "ordnance";
  slot: RailjackArmament["slot"];
  label: string;
}[] = [
  { role: "pilot", slot: "turret", label: "pilot turret" },
  { role: "gunner", slot: "turret", label: "side turrets" },
  { role: "ordnance", slot: "ordnance", label: "ordnance" },
];

/** Works out a Railjack build: the Plexus, components, stats and armament damage. */
export function calculateRailjackBuild(
  input: RailjackEngineInput,
  catalog: RailjackCatalog,
): RailjackResult {
  const errors: BuildIssue[] = [];
  const warnings: BuildIssue[] = [];
  const rules = new Set<RuleKey>([
    "railjackSlots",
    "railjackComponents",
    "railjackStats",
    "railjackArmaments",
  ]);
  const config = input.configuration;

  let railjack = catalog.railjacks.get(input.railjackId);
  if (!railjack) {
    errors.push({ code: "UNKNOWN_RAILJACK", message: `"${input.railjackId}" isn't a Railjack.` });
    railjack = [...catalog.railjacks.values()][0]!;
  }
  if (config.shards.some((s) => s.shardId) || config.arcanes.some((a) => a.arcaneId)) {
    errors.push({ code: "NO_SHARDS", message: "A Railjack takes no arcanes or Archon Shards." });
  }
  if (config.riven || config.weaponParts || config.modular || config.amp) {
    errors.push({ code: "NOT_A_RAILJACK_PART", message: "That doesn't go on a Railjack." });
  }

  // The Plexus.
  const layout = plexusSlotLayout(railjack);
  const bySlot = new Map(config.slots.map((s) => [s.slotId, s]));
  for (const s of config.slots) {
    if (!layout.some((l) => l.slotId === s.slotId)) {
      errors.push({ code: "UNKNOWN_SLOT", message: `Unknown Plexus slot "${s.slotId}".` });
    }
  }
  const bonuses = emptyPlexusBonuses();
  const used = new Set<string>();
  let drained = 0;
  let auraAdds = 0;
  const slots: PlexusSlotResult[] = layout.map((def) => {
    const chosen = bySlot.get(def.slotId);
    const capacitySlot = def.group === "integrated" || def.group === "aura";
    let polarity = def.defaultPolarity;
    if (chosen?.polarityOverride !== undefined) {
      const wanted = normalizeSlotPolarity(chosen.polarityOverride);
      if (!capacitySlot) {
        errors.push({
          code: "NO_POLARITY",
          message: `${def.label} slots take no polarity.`,
          slotId: def.slotId,
        });
      } else if (wanted && !(SETTABLE_POLARITIES as readonly string[]).includes(wanted)) {
        errors.push({
          code: "UNKNOWN_POLARITY",
          message: `Unknown polarity "${chosen.polarityOverride}".`,
          slotId: def.slotId,
        });
      } else polarity = wanted;
    }
    const empty: PlexusSlotResult = {
      ...def,
      mod: null,
      rank: 0,
      polarity: capacitySlot ? polarity : null,
      drain: 0,
      relation: null,
      lines: [],
    };
    if (!chosen?.modId) return empty;
    const mod = catalog.mods.get(chosen.modId);
    if (!mod) {
      errors.push({
        code: "UNKNOWN_MOD",
        message: `Unknown Plexus mod "${chosen.modId}".`,
        slotId: def.slotId,
      });
      return empty;
    }
    if (!plexusModFits(mod, def)) {
      const kind = mod.abilityType
        ? `${GROUP_LABEL[mod.group]} (${TYPE_LABEL[mod.abilityType]}) mod`
        : `${GROUP_LABEL[mod.group]} mod`;
      errors.push({
        code: "WRONG_SLOT",
        message: `${mod.name} is ${kind}; it doesn't go in the ${def.label} slot.`,
        slotId: def.slotId,
      });
      return empty;
    }
    if (used.has(mod.id)) {
      errors.push({
        code: "DUPLICATE_MOD",
        message: `${mod.name} is equipped twice.`,
        slotId: def.slotId,
      });
      return empty;
    }
    used.add(mod.id);
    if (chosen.rank > mod.maxRank) {
      errors.push({
        code: "RANK_TOO_HIGH",
        message: `${mod.name} goes up to rank ${mod.maxRank}.`,
        slotId: def.slotId,
      });
    }
    const rank = Math.min(chosen.rank, mod.maxRank);
    let drain = 0;
    let relation: SlotRelation | null = null;
    if (def.group === "aura") {
      const r = auraBonus(mod, rank, polarity);
      drain = r.drain;
      relation = r.relation;
      auraAdds += -r.drain;
    } else if (def.group === "integrated") {
      const r = modDrain(mod, rank, polarity);
      drain = r.drain;
      relation = r.relation;
      drained += r.drain;
    }
    const text = mod.rankDescriptions?.[rank] ?? [];
    const lines = text.map((line): PlexusModLine => {
      if (!capacitySlot) return { text: line, counted: false };
      const bonus = parsePlexusLine(line);
      if (bonus) {
        bonuses[bonus.stat] += bonus.value;
        rules.add("railjackMods");
      }
      return { text: line, counted: !!bonus };
    });
    return { ...def, mod, rank, polarity, drain, relation, lines };
  });

  const total = PLEXUS_CAPACITY + auraAdds;
  if (drained > total) {
    errors.push({
      code: "OVER_CAPACITY",
      message: `The Plexus mods need ${drained} capacity; it has ${total}.`,
    });
  }
  const capacitySlots = layout.filter((l) => l.group === "integrated" || l.group === "aura");
  const forma = countForma(
    capacitySlots.map((l) => l.defaultPolarity),
    slots.filter((s) => s.group === "integrated" || s.group === "aura").map((s) => s.polarity),
  );

  // Components.
  const setup = config.railjack;
  if (!setup) {
    errors.push({ code: "NO_SETUP", message: "Choose the Railjack's components." });
  }
  const components = RAILJACK_COMPONENT_KINDS.map((kind) =>
    componentResult(kind, setup?.components[kind], catalog, errors),
  );
  const value = (kind: RailjackComponentKind, stat: string) =>
    components.find((c) => c.kind === kind)!.values[stat] ?? 0;

  const hull = value("plating", "hull") * (1 + bonuses.hullAndArmor);
  const armor = value("plating", "armor") * (1 + bonuses.hullAndArmor);
  const shields = value("shieldArray", "shieldCapacity") * (1 + bonuses.shieldsAndRecharge);
  const speed = (railjack.baseStats.speed + value("engines", "engineSpeed")) * (1 + bonuses.speed);
  const boostMultiplier =
    (railjack.baseStats.boostMultiplier + value("engines", "engineBoost")) * (1 + bonuses.boost);
  const stats: RailjackStats = {
    hull,
    armor,
    effectiveHull: hull * (1 + armor / 300),
    shields,
    shieldRecharge:
      shields * value("shieldArray", "shieldRecharge") * (1 + bonuses.shieldsAndRecharge),
    shieldRechargeDelay: Math.max(
      0,
      railjack.baseStats.shieldRechargeDelay - value("shieldArray", "shieldRechargeDelayReduction"),
    ),
    speed,
    boostMultiplier,
    boostSpeed: speed * boostMultiplier,
    forgeCapacity: railjack.baseStats.forgeCapacity * (1 + bonuses.forgeCapacity),
    abilityStrength: 1 + value("reactor", "abilityStrength"),
    abilityDuration: 1 + value("reactor", "abilityDuration"),
    abilityRange: 1 + value("reactor", "abilityRange"),
  };

  // Armaments.
  const armaments: RailjackArmamentResult[] = [];
  for (const { role, slot, label } of ARMAMENT_ROLES) {
    const id = setup?.armaments[role] ?? null;
    if (!id) continue;
    const armament = catalog.armaments.get(id);
    if (!armament) {
      errors.push({ code: "UNKNOWN_ARMAMENT", message: `Unknown armament "${id}".` });
      continue;
    }
    if (armament.slot !== slot) {
      errors.push({ code: "WRONG_ARMAMENT", message: `${armament.name} isn't for the ${label}.` });
      continue;
    }
    armaments.push(armamentResult(role, armament, bonuses));
  }
  // Every Railjack has the Tunguska Cannon.
  const artillery = [...catalog.armaments.values()].find((a) => a.slot === "artillery");
  if (artillery) armaments.push(armamentResult("artillery", artillery, bonuses));

  if (!slots.some((s) => s.mod)) {
    warnings.push({ code: "EMPTY_PLEXUS", message: "The Plexus has no mods yet." });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    railjack,
    slots,
    capacity: { total, used: drained, remaining: total - drained },
    forma,
    components,
    bonuses,
    stats,
    armaments,
    rules: [...rules].map((key) => ({
      ruleId: RULES[key].id,
      summary: RULES[key].summary,
      status: RULES[key].status,
    })),
    calculationVersion: RAILJACK_CALCULATION_VERSION,
  };
}
