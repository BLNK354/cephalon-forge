import type { Shard, ShardColor } from "@cephalon-forge/shared";
import { slugify } from "../text";

/**
 * Archon Shards, authored by hand because warframe-items doesn't include them.
 * Values: https://wiki.warframe.com/w/Archon_Shard, cross-checked 2026-12-13 with
 * WFCD/warframe-worldstate-data v3.21.2 (data/archonShards.json), which also
 * gives the internal names.
 *
 * The two disagree twice, and we follow the wiki both times:
 * - Azure Health: WFCD says "+150%"; the wiki says a flat +150, like the other Azure stats.
 * - Topaz Health on Blast kill: WFCD gives regular shards the Tauforged values (2, max 450).
 *
 * Lines that match an engine stat pattern ("+10% Ability Strength") are calculated.
 */
interface EffectSource {
  id: string;
  /** Last part of the internal name; Tauforged adds "Mythic". */
  key: string;
  /** `{a|b}` is the regular|Tauforged value. */
  text: string;
}

const EFFECTS: Record<ShardColor, { code: string; effects: EffectSource[] }> = {
  crimson: {
    code: "ACC_RED",
    effects: [
      {
        id: "ability-strength",
        key: "WarframeAbilityStrength",
        text: "+{10|15}% Ability Strength",
      },
      {
        id: "ability-duration",
        key: "WarframeAbilityDuration",
        text: "+{10|15}% Ability Duration",
      },
      {
        id: "melee-critical-damage",
        key: "MeleeCritDamage",
        text: "+{25|37.5}% Melee Critical Damage",
      },
      {
        id: "primary-status-chance",
        key: "PrimaryStatusChance",
        text: "+{25|37.5}% Primary Status Chance",
      },
      {
        id: "secondary-critical-chance",
        key: "SecondaryCritChance",
        text: "+{25|37.5}% Secondary Critical Chance",
      },
    ],
  },
  amber: {
    code: "ACC_YELLOW",
    effects: [
      { id: "casting-speed", key: "WarframeCastingSpeed", text: "+{25|37.5}% Casting Speed" },
      {
        id: "energy-orbs",
        key: "WarframeGlobeEffectEnergy",
        text: "+{50|75}% Effectiveness on Energy Orbs",
      },
      {
        id: "health-orbs",
        key: "WarframeGlobeEffectHealth",
        text: "+{100|150}% Effectiveness on Health Orbs",
      },
      {
        id: "starting-energy",
        key: "WarframeStartingEnergy",
        text: "+{30|45}% of maximum Energy filled on spawn",
      },
      {
        id: "parkour-velocity",
        key: "WarframeParkourVelocity",
        text: "+{15|22.5}% Parkour Velocity",
      },
    ],
  },
  azure: {
    code: "ACC_BLUE",
    effects: [
      { id: "health", key: "WarframeHealthMax", text: "+{150|225} Health" },
      { id: "shields", key: "WarframeShieldMax", text: "+{150|225} Shield Capacity" },
      { id: "energy", key: "WarframeEnergyMax", text: "+{50|75} Energy Max" },
      { id: "armor", key: "WarframeArmourMax", text: "+{150|225} Armor" },
      { id: "health-regen", key: "WarframeRegen", text: "+{5|7.5} Health Regeneration/s" },
    ],
  },
  topaz: {
    code: "ACC_ORANGE",
    effects: [
      {
        id: "health-on-blast-kill",
        key: "WarframeHPBoostFromImpact",
        text: "+{1|2} Max Health per enemy killed with Blast Damage, up to {300|450}",
      },
      {
        id: "shields-on-blast-kill",
        key: "WarframeBlastProc",
        text: "Regenerate {5|7.5} Shields per enemy killed with Blast Damage",
      },
      {
        id: "secondary-critical-on-heat-kill",
        key: "WeaponCritBoostFromHeat",
        text: "+{1|1.5}% Secondary Critical Chance per kill on enemies affected by Heat Status, up to {50|75}%",
      },
      {
        id: "ability-damage-radiation",
        key: "WarframeRadiationDamageBoost",
        text: "+{10|15}% Ability Damage on enemies affected by Radiation Status",
      },
    ],
  },
  violet: {
    code: "ACC_PURPLE",
    effects: [
      {
        id: "ability-damage-electricity",
        key: "WarframeElectricDamageBoost",
        text: "+{10|15}% Ability Damage on enemies affected by Electricity Status",
      },
      {
        id: "primary-electricity-damage",
        key: "WarframeElectricDamage",
        text: "+{30|45}% Primary Electricity Damage, plus {10|15}% per Crimson, Azure or Violet Shard equipped",
      },
      {
        id: "melee-critical-damage",
        key: "WarframeCritDamageBoost",
        text: "+{25|37.5}% Melee Critical Damage, doubled when Max Energy is over 500",
      },
      {
        id: "orb-conversion",
        key: "Equilibrium",
        text: "Health pickups give {20|30}% Energy, and Energy pickups give {20|30}% Health",
      },
    ],
  },
  emerald: {
    code: "ACC_GREEN",
    effects: [
      {
        id: "toxin-status-damage",
        key: "WarframeToxinDamage",
        text: "+{30|45}% damage from Toxin Status Effects",
      },
      {
        id: "health-on-toxin",
        key: "WarframeToxinHeal",
        text: "Recover {2|3} Health each time a Toxin Status Effect damages an enemy",
      },
      {
        id: "ability-damage-corrosion",
        key: "WarframeCorrosiveDamageBoost",
        text: "+{10|15}% Ability Damage on enemies affected by Corrosive Status",
      },
      {
        id: "corrosive-stacks",
        key: "WarframeCorrosiveStack",
        text: "+{2|3} max stacks of Corrosive Status",
      },
    ],
  },
};

const KEY_PREFIX =
  "/Lotus/Upgrades/Invigorations/ArchonCrystalUpgrades/ArchonCrystalUpgrade" as const;

function shard(color: ShardColor, tauforged: boolean): Shard {
  const { code, effects } = EFFECTS[color];
  const name = `${tauforged ? "Tauforged " : ""}${color[0]!.toUpperCase()}${color.slice(1)} Archon Shard`;
  return {
    id: slugify(name),
    name,
    color,
    tauforged,
    effects: effects.map((e) => ({
      id: e.id,
      text: e.text.replace(/\{([^|]+)\|([^}]+)\}/g, (_, regular: string, tau: string) =>
        tauforged ? tau : regular,
      ),
      uniqueName: `${KEY_PREFIX}${e.key}${tauforged ? "Mythic" : ""}`,
    })),
    wikiUrl: "https://wiki.warframe.com/w/Archon_Shard",
    source: {
      dataset: "cephalon-forge-authored",
      uniqueName: `${code}${tauforged ? "_MYTHIC" : ""}`,
    },
  };
}

export const ARCHON_SHARDS: Shard[] = (Object.keys(EFFECTS) as ShardColor[]).flatMap((color) => [
  shard(color, false),
  shard(color, true),
]);
