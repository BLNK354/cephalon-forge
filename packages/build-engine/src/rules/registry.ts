/**
 * Every game rule the engine applies, with where it came from and how sure we
 * are. Researched 2026-11-26 against the Warframe wiki.
 *
 * - verified:   stated by a source and matching a worked example we test against.
 * - conflicting: sources disagree; we implement the most specific one and say so.
 * - unverified: no source found; we use the most plausible behaviour and warn.
 */
export type RuleStatus = "verified" | "conflicting" | "unverified";

export interface GameRule {
  id: string;
  summary: string;
  status: RuleStatus;
  sources: string[];
  notes?: string;
}

const WIKI = "https://wiki.warframe.com/w";

export const RULES = {
  baseCapacity: {
    id: "base-capacity",
    summary: "A rank 30 Warframe has 30 base mod capacity; an Orokin Reactor doubles it to 60.",
    status: "verified",
    sources: [`${WIKI}/Orokin_Reactor`],
    notes:
      "Reactor page worked example: '30 [Base] × 2 [Orokin Reactor] + 9 … × 2 = 78'. Update 38.5 added Mastery Rank capacity for low-rank items; any effect at rank 30 (e.g. Legendary Ranks) is not modelled.",
  },
  modDrain: {
    id: "mod-drain",
    summary: "A mod's drain at rank r is its base drain + r.",
    status: "verified",
    sources: [`${WIKI}/Polarity`, `${WIKI}/Update_38`],
    notes:
      "Checks: Serration (base 4, rank 10) costs 14; Primed Steady Hands (base 2, rank 10) costs 12 (Hotfix 38.5.9).",
  },
  matchingPolarity: {
    id: "matching-polarity",
    summary: "A matching slot polarity halves drain, rounded up.",
    status: "verified",
    sources: [`${WIKI}/Mod`, `${WIKI}/Polarity`],
    notes: "Serration costs 7 in a Madurai slot.",
  },
  mismatchedPolarity: {
    id: "mismatched-polarity",
    summary: "A mismatched slot polarity adds 25% drain, rounded to nearest (half up).",
    status: "conflicting",
    sources: [`${WIKI}/Mod`, `${WIKI}/Polarity`],
    notes:
      "Mod page gives a table (0-1:+0, 2-5:+1, 6-9:+2, 10-13:+3, 14-16:+4) matching round-half-up; Polarity page says 'rounded up'. We follow the table.",
  },
  noPolarity: {
    id: "no-polarity",
    summary: "A slot with no polarity leaves drain unchanged.",
    status: "verified",
    sources: [`${WIKI}/Aura`],
    notes: "Stated for aura slots; normal slots assumed identical.",
  },
  universalPolarity: {
    id: "universal-polarity",
    summary:
      "A Universal (Omni Forma / 'Any') slot halves any non-Umbra mod's drain; Umbra mods pay normal drain.",
    status: "verified",
    sources: [`${WIKI}/Omni_Forma`, `${WIKI}/Update_38`],
  },
  auraBonus: {
    id: "aura-bonus",
    summary: "An aura mod adds |base drain| + rank capacity; a matching aura slot doubles it.",
    status: "verified",
    sources: [`${WIKI}/Orokin_Reactor`, `${WIKI}/Aura`],
    notes: "Steel Charge (base -4, rank 5) adds 9, or 18 in a matching slot.",
  },
  auraMismatch: {
    id: "aura-mismatch",
    summary: "A mismatched aura slot gives 80% of the aura bonus, rounded down.",
    status: "conflicting",
    sources: [`${WIKI}/Aura`, `${WIKI}/Mod`, `${WIKI}/Polarity`],
    notes:
      "Aura page: 80% rounded down. Mod page: -25% rounded. Polarity page: -20%. We follow the Aura page.",
  },
  universalAura: {
    id: "universal-aura",
    summary: "An aura mod in a Universal aura slot gets the matching (doubled) bonus.",
    status: "unverified",
    sources: [],
    notes: "Omni Forma halves drain of normal mods; doubling for aura mods is assumed by analogy.",
  },
  umbraCrossPolarity: {
    id: "umbra-cross-polarity",
    summary:
      "Umbra mods in non-Umbra slots, and non-Umbra mods in Umbra slots, count as mismatched.",
    status: "unverified",
    sources: [`${WIKI}/Umbra_Mods`],
    notes: "Only Umbra-in-Umbra (match) is documented.",
  },
  specialModPolarity: {
    id: "special-mod-polarity",
    summary:
      "Mods whose own polarity is 'universal' or 'aura' are treated as unaffected by slot polarity.",
    status: "unverified",
    sources: [],
  },
  slotLayout: {
    id: "slot-layout",
    summary: "8 normal mod slots, 1 Exilus slot, and 1 aura slot (2 for Jade).",
    status: "unverified",
    sources: [`${WIKI}/Aura`],
    notes:
      "Jade's second aura slot is verified ('two with Jade'). The 8 normal slots are standard but not quoted by a source we read.",
  },
  exilusEligibility: {
    id: "exilus-eligibility",
    summary: "Only Exilus-compatible mods (source flag isUtility) fit the Exilus slot.",
    status: "verified",
    sources: [`${WIKI}/Exilus_Adapter`],
    notes:
      "isUtility covers every mod on the wiki's Exilus list; 8 flagged mods aren't on that list (see EXILUS_UNCONFIRMED).",
  },
  noDuplicates: {
    id: "no-duplicates",
    summary:
      "A mod and its variants (e.g. Flow, Primed Flow, Archon Flow) can't be equipped together.",
    status: "verified",
    sources: [`${WIKI}/Mod`],
    notes:
      "Variant families are derived by stripping Primed/Umbral/Archon prefixes; that grouping is ours.",
  },
  capacityLimit: {
    id: "capacity-limit",
    summary: "Total drain can't exceed capacity.",
    status: "verified",
    sources: [`${WIKI}/Mod`],
  },
  formaTypes: {
    id: "forma-types",
    summary:
      "Forma sets standard polarities; Umbra Forma sets Umbra (not on aura/Exilus); Omni Forma sets Universal. Polarities can be swapped between slots for free.",
    status: "verified",
    sources: [`${WIKI}/Forma`, `${WIKI}/Umbra_Forma`, `${WIKI}/Omni_Forma`, `${WIKI}/Update_38`],
    notes:
      "Forma count is the minimum needed assuming free polarity swaps (Update 38.5 / Techrot Encore).",
  },

  // ── Stats (Milestone D) ────────────────────────────────────────────────
  modEffectText: {
    id: "mod-effect-text",
    summary:
      "Mod effects are read from the source's per-rank effect text; only exact stat lines are calculated.",
    status: "verified",
    sources: ["https://github.com/WFCD/warframe-items"],
    notes: "Lines with conditions or other mechanics are reported as not calculated.",
  },
  abilityStacking: {
    id: "ability-stacking",
    summary:
      "Ability Strength, Duration and Efficiency start at 100% and mod bonuses add together.",
    status: "verified",
    sources: [
      `${WIKI}/Calculating_Bonuses`,
      `${WIKI}/Ability_Duration`,
      `${WIKI}/Ability_Efficiency`,
    ],
  },
  abilityRangeStacking: {
    id: "ability-range-stacking",
    summary: "Ability Range starts at 100% and mod bonuses add together.",
    status: "unverified",
    sources: [`${WIKI}/Ability_Range`],
    notes: "Assumed to work like the other ability stats; no source states it.",
  },
  noAbilityCaps: {
    id: "no-ability-caps",
    summary: "No minimum or maximum is applied to ability stats.",
    status: "unverified",
    sources: [],
    notes:
      "No general caps are documented; community-cited floors (e.g. duration, range) aren't confirmed.",
  },
  efficiencyCost: {
    id: "efficiency-cost",
    summary: "Energy cost = base cost × max(200% − Efficiency, 25%).",
    status: "verified",
    sources: [`${WIKI}/Ability_Efficiency`],
    notes: "Example: 25 energy with +30% Efficiency costs 17.5.",
  },
  survivabilityMods: {
    id: "survivability-mods",
    summary:
      "Health, Shield, Energy and Armor mod bonuses add together and multiply the Warframe's rank 30 value.",
    status: "verified",
    sources: [`${WIKI}/Vitality`, `${WIKI}/Energy`, `${WIKI}/Shield`, `${WIKI}/Armor`],
    notes: "Excalibur: 370 rank 30 Health × (1 + 100% Vitality) = 740.",
  },
  rank30BaseStats: {
    id: "rank-30-base-stats",
    summary:
      "The data source has rank 0 Health, Shields, Energy and Armor; the per-Warframe rank 30 bonus isn't included, so final values aren't calculated.",
    status: "verified",
    sources: [`${WIKI}/Vitality`, `${WIKI}/Energy`],
    notes:
      "Frost: 270 Health at rank 0, 370 at rank 30. Volt Prime: 200 Energy at rank 0, 300 at rank 30.",
  },
  sprintStacking: {
    id: "sprint-stacking",
    summary: "Sprint Speed = the Warframe's sprint stat × (1 + sum of sprint bonuses).",
    status: "verified",
    sources: [`${WIKI}/Sprint_Speed`],
  },
  modSetBonuses: {
    id: "mod-set-bonuses",
    summary: "Mod set bonuses (e.g. Umbral, Augur) aren't calculated.",
    status: "unverified",
    sources: [],
  },

  // ── Arcanes and Archon Shards (researched 2026-12-13) ──────────────────
  arcaneSlots: {
    id: "arcane-slots",
    summary: "A Warframe has 2 arcane slots and can't equip the same arcane twice.",
    status: "verified",
    sources: [`${WIKI}/Arcane_Enhancement`],
    notes: "An old Arcane Helmet takes up one of the two slots; helmets aren't modelled.",
  },
  arcaneRevives: {
    id: "arcane-revives",
    summary: "Each Warframe arcane at rank 3 or higher adds one revive.",
    status: "verified",
    sources: [`${WIKI}/Arcane_Enhancement`],
  },
  shardSlots: {
    id: "shard-slots",
    summary:
      "A Warframe has 5 Archon Shard slots. Each shard gives one chosen effect, and the same effect can be used more than once.",
    status: "verified",
    sources: [`${WIKI}/Archon_Shard`],
  },
  shardFlatStats: {
    id: "shard-flat-stats",
    summary:
      "Health, Shield, Energy and Armor from shards are flat amounts added after all other bonuses.",
    status: "verified",
    sources: [`${WIKI}/Archon_Shard`],
    notes: "They give nothing to Warframes without Shields (e.g. Inaros) or Energy (e.g. Lavos).",
  },
} as const satisfies Record<string, GameRule>;

export type RuleKey = keyof typeof RULES;

/** Exilus-flagged mods that the wiki's Exilus list doesn't include. */
export const EXILUS_UNCONFIRMED = new Set([
  "Amar's Anguish",
  "Boreal's Anguish",
  "Nira's Anguish",
  "Fused Reservoir",
  "Hushed Invisibility",
  "Parry",
  "Repair Dispensary",
  "Swing Line",
]);
