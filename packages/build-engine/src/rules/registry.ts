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

  // ── Weapons (V0.6). Researched 2026-12-18 against the wiki pages named in each source.
  weaponSlotLayout: {
    id: "weapon-slot-layout",
    summary:
      "Weapons have 8 mod slots, one Exilus slot and one arcane slot; melee weapons also have a stance slot.",
    status: "verified",
    sources: [`${WIKI}/Exilus_Weapon_Adapter`, `${WIKI}/Stance`],
    notes:
      "The Exilus slot needs an Exilus Weapon Adapter in game; the builder assumes it's fitted.",
  },
  weaponCapacity: {
    id: "weapon-capacity",
    summary:
      "A max-rank weapon has capacity equal to its rank (30); an Orokin Catalyst doubles it.",
    status: "verified",
    sources: [`${WIKI}/Orokin_Catalyst`],
    notes: "Catalyst page: a rank 30 weapon with a Catalyst has 60.",
  },
  companionSlots: {
    id: "companion-slots",
    summary:
      "Companions have 10 mod slots and 30 capacity at rank 30 (60 with an Orokin Reactor); no aura, Exilus, arcane or shard slots.",
    status: "verified",
    sources: [`${WIKI}/Companion`, `${WIKI}/Orokin_Reactor`],
  },
  companionStats: {
    id: "companion-stats",
    summary:
      "A sentinel's Health, Shields and Armor at rank 30 are 3.5× its rank 0 values; beasts have their rank 30 values from rank 0. Mod bonuses add together and multiply them.",
    status: "verified",
    sources: [`${WIKI}/Sentinel`, `${WIKI}/Companion`],
    notes:
      "Sentinel page 'Max Stats': Helios Prime 700/300/100 → 2450/1050/350. Companion page (Update 37): 'simply given Companions what would end up being their Rank 30 values at Rank 0'.",
  },
  archwingSlots: {
    id: "archwing-slots",
    summary:
      "Archwings have 8 mod slots and 30 capacity at rank 30 (60 with an Orokin Reactor); no aura, Exilus, arcane or shard slots.",
    status: "verified",
    sources: [`${WIKI}/Archwing`, `${WIKI}/Orokin_Reactor`],
  },
  archwingStats: {
    id: "archwing-stats",
    summary:
      "An Archwing gains 250 Health, 200 Shields and 50 Energy from rank 0 to 30; Armor doesn't grow. Since Update 34, Health, Shield, Energy and Armor mods multiply the rank 30 values.",
    status: "verified",
    sources: [`${WIKI}/Archwing`],
    notes:
      "Archwing page, Update 34 notes: 'Archwings have also been updated to apply Health / Shield / Energy / Armor values to Max Rank stats', with every Archwing's base and max rank values (Amesha Health 650 → 900, Shields 220 → 420, Energy 220 → 270). Read 2026-12-21.",
  },
  archwingAbilityStats: {
    id: "archwing-ability-stats",
    summary:
      "Archwing ability mods (Morphic Transformer, System Reroute, Energy Amplifier, Efficient Transferral) add to 100% Ability Strength, Efficiency, Range and Duration like Warframe mods; Flight Speed mods multiply the Archwing's flight speed.",
    status: "verified",
    sources: [`${WIKI}/Archwing_Mods`, `${WIKI}/Ability_Efficiency`],
    notes:
      "Ability Efficiency is capped at 175% as for Warframes; the Archwing pages don't give a different cap.",
  },
  necramechSlots: {
    id: "necramech-slots",
    summary:
      "Necramechs have 12 mod slots. 5 Forma take them from rank 30 to 40, which gives 40 capacity (80 with an Orokin Reactor); builds here assume rank 40. No aura, Exilus, arcane or shard slots.",
    status: "verified",
    sources: [`${WIKI}/Necramech`, `${WIKI}/Orokin_Reactor`],
    notes:
      "Necramech page, 'Ranking and Modding': 'Necramechs feature 12 mod slots … each polarization increases its rank by 2, up to a max of 40 after 5 Forma, increasing mod capacity to a total of 80 at rank 40 (with an Orokin Reactor installed)'. Each of those Forma also sets a slot's polarity, so the Forma counted here are the ones that change a polarity. Read 2026-12-21.",
  },
  necramechStats: {
    id: "necramech-stats",
    summary:
      "A Necramech gains 1000 Health, 200 Shields and 50 Energy from rank 0 to max rank; Armor doesn't grow. Since Update 34, Health, Shield, Energy and Armor mods multiply the max rank values.",
    status: "verified",
    sources: [`${WIKI}/Necramech`],
    notes:
      "Necramech page, Update 34 notes: 'Necramechs have also been updated to apply Health / Shield / Energy / Armor values to Max Rank stats' (Bonewidow Health 1880 → 2880, Shields 430 → 630, Energy 175 → 225; Voidrig Health 1400 → 2400, Shields 850 → 1050). Read 2026-12-21. Necramech Intrinsics (rank 9: +25% Health and Shields) belong to the player, not the build, and aren't counted.",
  },
  necramechAbilityStats: {
    id: "necramech-ability-stats",
    summary:
      "Necramech ability mods (Intensify, Streamline, Stretch, Continuity) add to 100% Ability Strength, Efficiency, Range and Duration like Warframe mods.",
    status: "verified",
    sources: [`${WIKI}/Necramech`, `${WIKI}/Ability_Efficiency`],
    notes:
      "Ability Efficiency is capped at 175% as for Warframes; the Necramech page doesn't give a different cap.",
  },
  kdriveSlots: {
    id: "kdrive-slots",
    summary:
      "K-Drives have 8 mod slots and 30 capacity at rank 30 (60 with an Orokin Reactor); no aura, Exilus, arcane or shard slots. They take Forma and a Reactor without gilding.",
    status: "verified",
    sources: [`${WIKI}/K-Drive`, `${WIKI}/Mod`],
    notes:
      "Mod page: 'Archwings and K-Drives have 8 general slots'; K-Drive page: they level to 30 and 'can also be fitted with Orokin Reactors and Forma … requiring no gilding'. Read 2026-12-22.",
  },
  kdriveStats: {
    id: "kdrive-stats",
    summary:
      "Every K-Drive has 18 Speed, 21 Boost Speed, 2.5 Jump Height and a 1.5 s Jump Charge Time, whatever its parts; K-Drive mods add percentages to these.",
    status: "verified",
    sources: [`${WIKI}/K-Drive`, `${WIKI}/Module:Vehicles/data`],
    notes:
      "K-Drive page notes (rev 2820825): 'All K-Drives have base stats of 21.00 Boost Speed, 0.00 Double Jump Height, 1.50 Jump Charge Time, 2.50 Jump Height, and 18.00 Speed. K-Drive parts are purely cosmetic.' Double jump height is 0, so Poppin' Vert isn't shown as a number; Vapor Trail's boost only counts while it uses energy, so it isn't counted.",
  },
  ampParts: {
    id: "amp-parts",
    summary:
      "An Amp is a prism (first fire), a scaffold (second fire) and a brace (a bonus). Any prism goes with any scaffold and brace, but the Mote Amp comes built. It takes no mods; it has two Amp arcane slots, and the Operator has two arcane slots of its own.",
    status: "verified",
    sources: [`${WIKI}/Amp`, `${WIKI}/Mote_Amp`, `${WIKI}/Arcane_Enhancement`],
    notes:
      "Amp page rev 2827463: 7 parts of each kind, 343 Amps; 'All Amps possess two Arcane Enhancement slots, the second of which must be unlocked with an Amp Arcane Adapter' (assumed unlocked). Arcane Enhancement rev 2829714: two arcanes on the Operator and on its Amp. Since Update 32 Amps have full stats when built; gilding doesn't change them.",
  },
  ampEnergy: {
    id: "amp-energy",
    summary:
      "An Amp has 100 energy, recharging 30 a second after 2 seconds without firing. Braces change these; Madurai's Inner Gaze adds 40% energy and Eternal Gaze 60% recharge rate.",
    status: "verified",
    sources: [
      `${WIKI}/Amp`,
      `${WIKI}/Clapkra_Brace`,
      `${WIKI}/Anspatha_Brace`,
      `${WIKI}/Focus/Madurai`,
    ],
    notes:
      "Clapkra Brace (rev 2618540): 140 energy, '196 energy' with a maxed Inner Gaze (×1.4). Anspatha (rev 2680827): recharge 30/s to 45/s. Mote Amp (rev 2798752): 'Regenerates 30 energy per second' after 'a 2-second delay'. Madurai's passives are counted when Madurai is the chosen school.",
  },
  ampDamage: {
    id: "amp-damage",
    summary:
      "Amp damage is shown without enemies: a shot's damage (every hit and explosion, times multishot), its average with critical hits, per second while firing, and per second over a full drain and recharge.",
    status: "unverified",
    sources: [`${WIKI}/Module:Weapons/data/modular`, `${WIKI}/Critical_Hit`],
    notes:
      "Part stats from Module:Weapons/data/modular rev 2821326. Average hit = damage × (1 + critical chance × (critical multiplier − 1)). Shots per second is the fire rate, or 1 ÷ charge time for charged scaffolds; burst counts and travel time are left out. Lohrin's and Certus's chances are added flat, before arcane bonuses multiply.",
  },
  ampArcanes: {
    id: "amp-arcanes",
    summary:
      "Amp arcanes are counted at their chosen rank as if their condition is met and their effect is up (a headshot for Virtuos Shadow, a drained Amp for Eternal Onslaught). Virtuos Forge, Spike, Surge and Trojan turn Void damage into their element. Operator arcanes and Focus nodes are shown as text.",
    status: "unverified",
    sources: [`${WIKI}/Arcane_Enhancement#Amp_Arcanes`],
    notes:
      "Values come from each arcane's rank text in the source. Critical and status chance bonuses multiply the Amp's chance like mods do; this is assumed, the wiki doesn't say.",
  },
  railjackSlots: {
    id: "railjack-slots",
    summary:
      "The Plexus has 8 integrated mod slots and an aura slot that share its capacity (60: rank 30 with its built-in Orokin Reactor; the aura adds to it), and takes one Defensive, one Offensive and one Super each of Battle and Tactical mods, which use no capacity.",
    status: "verified",
    sources: [`${WIKI}/Plexus`, `${WIKI}/Plexus_Mods`],
    notes:
      "Plexus rev 2827319: 'nine Integrated mod slots (including one Aura slot)', rank 30, comes with an Orokin Reactor and Vazarin, Madurai and Naramon polarities, which can be changed with Forma. The page doesn't say which slots have them; the builder puts them on the first three. Plexus Mods rev 2790133 lists which Battle and Tactical mods are Defensive, Offensive and Super. Drain and the aura bonus work as on Warframes.",
  },
  railjackComponents: {
    id: "railjack-components",
    summary:
      "Shield Arrays, Engines, Plating and Reactors come as Sigma parts with fixed stats, or as Lavan, Vidar and Zetki parts with stats rolled in a range for their Mk; the player types in their own roll.",
    status: "verified",
    sources: [
      `${WIKI}/Railjack/Components`,
      `${WIKI}/Shield_Array`,
      `${WIKI}/Engines`,
      `${WIKI}/Plating`,
      `${WIKI}/Reactor`,
    ],
    notes:
      "Ranges from each page's tier table (read 2026-12-22). Mk III house parts also roll a random extra trait, which isn't modelled.",
  },
  railjackStats: {
    id: "railjack-stats",
    summary:
      "A Railjack's hull and armor come from its Plating, shields from its Shield Array, speed and boost from its Engines, and Battle ability strength, duration and range from its Reactor; Plexus mods add percentages.",
    status: "conflicting",
    sources: [`${WIKI}/Railjack/Main`, `${WIKI}/Engines`, `${WIKI}/Plating`],
    notes:
      "Speed = (150 + Engines speed) × (1 + Conic Nozzle); boost = (1.25 + Engines boost) × (1 + Ion Burn); boost speed = speed × boost (Engines rev 2786980). Effective hull = hull × (1 + armor ÷ 300): Sigma Plating Mk III (2450 hull, 1625 armor) gives the Plating page's 15721. Railjack/Main lists a ×1.3 boost, but the Engines formula starts from 1.25, which is used. Shields recharge a share of max shields a second after 5 s, less the Shield Array's reduction. Forge capacity 200.",
  },
  railjackMods: {
    id: "railjack-mods",
    summary:
      "Integrated mods with a plain bonus (Hyperstrike, Predator, Section Density, Conic Nozzle, Ion Burn, Warhead, Overloader, Ripload, Forward Artillery, the Ironclad and Orgone Tuning auras) are counted; bonuses with a condition (while, when, per kill, vs a faction) are shown as text.",
    status: "unverified",
    sources: [`${WIKI}/Plexus_Mods`],
    notes:
      "Read from each mod's rank text in the source. Percent bonuses add to the base stat (+75% Turret Damage multiplies turret damage by 1.75), as Warframe mods do; this is assumed for Railjack.",
  },
  railjackArmaments: {
    id: "railjack-armaments",
    summary:
      "Turret, ordnance and Tunguska Cannon damage is shown without enemies: a shot's damage (times multishot), its average with critical hits, and turret damage per second while firing, before heat.",
    status: "unverified",
    sources: [`${WIKI}/Railjack/Armaments`, `${WIKI}/Module:Weapons/data/railjack`],
    notes:
      "Turret stats from the source (Railjack.json), ordnance and the Tunguska Cannon from Module:Weapons/data/railjack rev 2817340. Average hit = damage × (1 + critical chance × (critical multiplier − 1)). Turret heat and overheating, Intrinsics and house traits are left out.",
  },
  heavyWeaponStats: {
    id: "heavy-weapon-stats",
    summary:
      "An arch-gun used as a heavy weapon in normal missions has its own class and stats (the wiki's 'Atmosphere' entry); its mods are the same.",
    status: "verified",
    sources: [`${WIKI}/Archgun`, `${WIKI}/Module:Weapons/data/archwing`],
    notes:
      "Archgun page, 'Atmospheric': a Gravimag-enabled arch-gun is called down with the Archgun Deployer as a heavy weapon; atmospheric arch-guns lack damage falloff. Update 33's notes: arch-guns were rebalanced 'in Archwing mode only'.",
  },
  linkMods: {
    id: "link-mods",
    summary:
      "Link mods (Link Vitality, Link Redirection, Link Fiber) add a share of your Warframe's stats, so they aren't counted on the companion alone.",
    status: "verified",
    sources: [`${WIKI}/Link_Vitality`],
  },
  preceptPriority: {
    id: "precept-priority",
    summary:
      "Precepts are used by slot order: the top left slot has the highest priority, the bottom right the lowest.",
    status: "verified",
    sources: [`${WIKI}/Sentinel`],
  },
  companionIncompatibleMods: {
    id: "companion-incompatible-mods",
    summary:
      "Some companion mods can't be equipped together, e.g. Link Vitality with Enhanced Vitality (wiki mod data).",
    status: "verified",
    sources: [`${WIKI}/Module:Mods/data`],
  },
  companionWeaponSlots: {
    id: "companion-weapon-slots",
    summary:
      "Companion weapons have 8 mod slots and no Exilus or arcane slot. Sentinel weapons take the mods of their type; beast claws take beast claw mods and a posture.",
    status: "verified",
    sources: [`${WIKI}/Sentinel`, `${WIKI}/Beast_Claws_Mods`],
    notes:
      "Sentinel page: 'Robotic weapons do not possess an Exilus slot and cannot equip Arcane Enhancements.' Mods the wiki marks as not for SENTINEL_WEAPON are left out by the data.",
  },
  modularParts: {
    id: "modular-parts",
    summary:
      "MOAs are built from a Model, Core, Gyro and Bracket; Hounds from a Model, Core, Bracket and Stabilizer. Cores and Gyros (and Hound Brackets) add percent bonuses to the base 350 health, shields and armour, which add to mod bonuses; a Hound's Core sets its base stats. A MOA's Bracket or a Hound's Stabilizer adds one polarity to the four Penjaga slots.",
    status: "verified",
    sources: [`${WIKI}/MOA_(Companion)`, `${WIKI}/Hound_(Companion)`],
    notes:
      "Part stats are written by hand in data-pipeline/src/authored/companion-parts.ts. Where the extra polarity sits among the slots isn't stated; we put it in the fifth slot.",
  },
  gilding: {
    id: "gilding",
    summary:
      "Gilding a MOA or Hound doubles its parts' bonuses and lets it take Forma. Ungilded, it can still use an Orokin Reactor.",
    status: "verified",
    sources: [`${WIKI}/MOA_(Companion)`, `${WIKI}/Hound_(Companion)`],
    notes:
      "Hound page: Bracket modifiers 'are doubled once the Hound is Gilded'. The MOA page's crafting tables are twice its gallery values and match its gilded stat ranges. MOA page: 'A newly built MOA cannot be … Polarized … However, they can be equipped with an Orokin Reactor.'",
  },
  modularPreceptLimits: {
    id: "modular-precept-limits",
    summary:
      "A MOA can equip at most 2 of the 8 MOA precepts; a Hound one Audit, one Denial and one Prospectus precept. Any MOA or Hound can use them, whichever part they came with.",
    status: "verified",
    sources: [`${WIKI}/MOA_(Companion)`, `${WIKI}/Hound_(Companion)`],
  },
  modularWeaponParts: {
    id: "modular-weapon-parts",
    summary:
      "A Kitgun's stats come from its Chamber and grip (damage, fire rate, beam range) and its loader (critical and status chance added, magazine size, reload). A Zaw's damage is its Strike's plus its grip's and link's, times the Strike's factor when two-handed; its speed adds the grip's, Strike's and link's.",
    status: "verified",
    sources: [
      `${WIKI}/Kitgun`,
      `${WIKI}/Zaw`,
      `${WIKI}/Zaw_Stats`,
      `${WIKI}/Module:Modular/data`,
      `${WIKI}/Module:Modular/data/kitgun`,
    ],
    notes:
      "Part stats are written by hand in data-pipeline/src/authored/modular-weapons.ts from Module:Modular/data. The sums were checked against the wiki's generated Kitgun builds and its Zaw Stats table. Zaws have no heavy attack, slam or slide numbers on the wiki, so those aren't shown.",
  },
  modularWeaponGilding: {
    id: "modular-weapon-gilding",
    summary:
      "A Kitgun or Zaw must be gilded before it takes Forma or a Kitgun or Zaw arcane. Those arcanes go in their own slot, beside the usual weapon arcane.",
    status: "verified",
    sources: [`${WIKI}/Kitgun`, `${WIKI}/Zaw`],
    notes:
      "Kitgun page: a newly built Kitgun cannot be 'Polarized … or have Kitgun Arcanes installed'; Kitgun arcanes 'can be installed simultaneously with Secondary/Primary arcanes'. Zaw page: 'Gilded Zaws can be further improved through the installation of Exodia Arcanes'.",
  },
  beastClawsCatalyst: {
    id: "beast-claws-catalyst",
    summary:
      "Beast claws come with an Orokin Catalyst installed, so they always have 60 capacity at rank 30.",
    status: "verified",
    sources: [`${WIKI}/Kavat`],
    notes:
      "Kavat page: beast weapons 'have pre-installed Orokin Catalysts, have a \"Posture\" Mod slot similar to Aura and Stance Mods'.",
  },
  overlevelCapacity: {
    id: "overlevel-capacity",
    summary:
      "Kuva, Tenet, Coda and similar weapons reach rank 40 and have 40 capacity (80 with a Catalyst).",
    status: "unverified",
    sources: [`${WIKI}/Kuva_Weapons`],
    notes:
      "The wiki says these weapons rank up to 40 through Forma; that capacity follows rank is our inference from the Catalyst page.",
  },
  stanceBonus: {
    id: "stance-bonus",
    summary:
      "A stance adds capacity like an aura: its drain value plus rank, doubled in a matching slot.",
    status: "verified",
    sources: [`${WIKI}/Stance`],
    notes:
      "Stance page: every stance gives 5 when maxed, 10 in a matching slot (Blind Justice: 2 + 3 ranks).",
  },
  stanceMismatch: {
    id: "stance-mismatch",
    summary: "A stance in a mismatched slot adds 20% less capacity, rounded down, as auras do.",
    status: "unverified",
    sources: [`${WIKI}/Stance`],
    notes:
      "The Stance page says a mismatch reduces the bonus but gives no amount; we use the aura rule.",
  },
  weaponIncompatibleMods: {
    id: "weapon-incompatible-mods",
    summary:
      "Some weapon mods can't be equipped together (Critical Delay and Point Strike, Serration and Amalgam Serration).",
    status: "verified",
    sources: [`${WIKI}/Critical_Delay`, `${WIKI}/Amalgam_Serration`],
    notes: "Lists come from the wiki's mod data (Module:Mods/data, field Incompatible).",
  },
  auraWeaponBonus: {
    id: "aura-weapon-bonus",
    summary:
      "Weapon auras add to the matching mods: Rifle, Pistol, Shotgun Amp, Dead Eye and Steel Charge to base damage (like Serration), Elemental Focus to status chance.",
    status: "verified",
    sources: [
      `${WIKI}/Rifle_Amp`,
      `${WIKI}/Pistol_Amp`,
      `${WIKI}/Shotgun_Amp`,
      `${WIKI}/Dead_Eye`,
      `${WIKI}/Steel_Charge`,
      `${WIKI}/Elemental_Focus`,
    ],
    notes:
      "Rifle Amp: 'Base Damage × (1 + Serration + Heavy Caliber + Rifle Amp)', also bows, sniper rifles and launchers, not shotguns. Pistol Amp: all secondaries. Dead Eye: sniper rifles only. Steel Charge: melee, additive with Pressure Point. Elemental Focus: all weapons, additive with status chance mods. Read 2026-12-20. Companion weapons are left out: no page says auras reach them.",
  },
  weaponModEffectText: {
    id: "weapon-mod-effect-text",
    summary:
      "Weapon mod effects are read from their text; only unconditional lines naming an arsenal stat are counted.",
    status: "verified",
    sources: [`${WIKI}/Damage/Calculation`],
    notes:
      "On-kill, on-hit, when-aiming, faction and set effects aren't in the arsenal and are listed as not counted.",
  },
  weaponStatScaling: {
    id: "weapon-stat-scaling",
    summary:
      "Critical chance, critical multiplier, status chance, fire rate, multishot and magazine are base × (1 + sum of bonuses).",
    status: "verified",
    sources: [`${WIKI}/Critical_Hit`, `${WIKI}/Multishot`, `${WIKI}/Fire_Rate`],
    notes:
      "Braton 12% with Point Strike (+150%) has 30%; Lex with +180% multishot fires 2.8 projectiles. The game also stores the critical multiplier in steps of 32/4095, which we don't model (a difference under 0.01).",
  },
  bowFireRate: {
    id: "bow-fire-rate",
    summary: "Fire rate mods marked “x2 for Bows” give bows twice the bonus.",
    status: "verified",
    sources: [`${WIKI}/Speed_Trigger`],
    notes: "Stated in the mods' own text.",
  },
  semiAutoCap: {
    id: "semi-auto-cap",
    summary: "Semi-automatic weapons fire at most 10 times a second.",
    status: "verified",
    sources: [`${WIKI}/Fire_Rate`],
  },
  reloadTime: {
    id: "reload-time",
    summary: "Reload time is base reload ÷ (1 + reload speed bonuses).",
    status: "verified",
    sources: [`${WIKI}/Reload`],
    notes: "Braton 2.0 s with Fast Hands (+30%) reloads in 1.54 s.",
  },
  magazineRounding: {
    id: "magazine-rounding",
    summary:
      "Magazine size is base × (1 + bonuses), rounded to the nearest whole round; bows don't use magazine bonuses.",
    status: "unverified",
    sources: [`${WIKI}/Ammo`],
    notes: "The wiki doesn't state how magazine size rounds.",
  },
  physicalDamageMods: {
    id: "physical-damage-mods",
    summary: "Impact, Puncture and Slash mods only raise that part of the weapon's base damage.",
    status: "verified",
    sources: [`${WIKI}/Damage`, `${WIKI}/Damage/Calculation`],
    notes: "Slash 40 with Maim (+120%) becomes 87.5 after rounding to 1/32 of the base.",
  },
  elementalDamageMods: {
    id: "elemental-damage-mods",
    summary: "Elemental mods add a share of the weapon's whole base damage, whatever its types.",
    status: "verified",
    sources: [`${WIKI}/Damage`, `${WIKI}/Damage/Calculation`],
    notes: "Nagantaka Prime (173) with Cryo Rounds and Malignant Force: Viral 259.5.",
  },
  elementOrder: {
    id: "element-order",
    summary:
      "Elements combine in pairs in slot order, top left to bottom right; the weapon's own elements come last unless a mod of the same element is equipped.",
    status: "verified",
    sources: [`${WIKI}/Damage`],
    notes:
      "Cold, Toxin, Heat, Electricity gives Viral and Radiation. A weapon's own combined element (Detron's Radiation) never combines further.",
  },
  baseDamageMods: {
    id: "base-damage-mods",
    summary: "Damage mods (Serration, Pressure Point) multiply every damage type.",
    status: "verified",
    sources: [`${WIKI}/Damage/Calculation`],
  },
  damageQuantization: {
    id: "damage-quantization",
    summary:
      "Each damage type is rounded to the nearest 1/32 of the weapon's base damage before damage mods.",
    status: "verified",
    sources: [`${WIKI}/Damage/Calculation`],
    notes:
      "The wiki says the page is still being worked on. Its worked example (Nagantaka Prime) is in our tests. The arsenal's total damage line isn't rounded this way.",
  },
  averageCritical: {
    id: "average-critical",
    summary:
      "Average damage counts critical hits as 1 + critical chance × (critical multiplier − 1), which also covers chances above 100%.",
    status: "verified",
    sources: [`${WIKI}/Critical_Hit`],
    notes: "Paris with no critical mods: ×1.3.",
  },
  burstDps: {
    id: "burst-dps",
    summary: "Burst damage per second is the average shot × fire rate.",
    status: "verified",
    sources: [`${WIKI}/Damage/Calculation`],
  },
  sustainedDps: {
    id: "sustained-dps",
    summary:
      "Sustained damage per second is burst × shots per magazine ÷ (fire rate × reload time + shots per magazine).",
    status: "verified",
    sources: [`${WIKI}/Damage/Calculation`],
    notes: "Assumes one round per shot; battery and per-shell reloads aren't modelled yet.",
  },
  chargeFireRate: {
    id: "charge-fire-rate",
    summary:
      "Charged weapons fire every charge time + 1 ÷ fire rate seconds; fire rate bonuses shorten both.",
    status: "conflicting",
    sources: [`${WIKI}/Damage/Calculation`, `${WIKI}/Fire_Rate`],
    notes:
      "Damage/Calculation gives 1 ÷ (charge time + 1 ÷ fire rate); Fire Rate gives 1 ÷ charge time for bows. We follow Damage/Calculation.",
  },
  statusPerSecond: {
    id: "status-per-second",
    summary: "Status effects per second are status chance × projectiles per shot × fire rate.",
    status: "verified",
    sources: [`${WIKI}/Status_Effect`, `${WIKI}/Multishot`],
    notes: "Each projectile rolls its own status chance.",
  },

  // ── Melee (V0.6, step 4). Researched 2026-12-18 on the wiki's Melee page and mod pages.
  heavyAttackDamage: {
    id: "heavy-attack-damage",
    summary:
      "A heavy attack deals the modded damage × the weapon class's heavy attack multiplier × the combo multiplier.",
    status: "verified",
    sources: [`${WIKI}/Melee#Heavy_Attack_Damage`],
    notes:
      "The data's heavy attack damage already includes the class multiplier (Nikana Prime: 198 × 5 = 990). Paracesis with Pressure Point and Fever Strike at 7× combo: 222 × 2.2 × 1.9 × 6 × 7.",
  },
  heavyOnlyDamage: {
    id: "heavy-only-damage",
    summary:
      "“Melee Damage on Heavy Attack” (Killing Blow) adds to Pressure Point, on heavy attacks and heavy slams only.",
    status: "verified",
    sources: [`${WIKI}/Melee#Melee_Damage_on_Heavy_Attack`],
  },
  heavyCriticalChance: {
    id: "heavy-critical-chance",
    summary: "Mods marked “x2 for Heavy Attacks” (True Steel) give heavy attacks twice the bonus.",
    status: "verified",
    sources: [`${WIKI}/True_Steel`],
    notes: "Stated in the mods' own text.",
  },
  comboScaling: {
    id: "combo-scaling",
    summary:
      "Blood Rush and Weeping Wounds add their bonus × (combo multiplier − 1) to critical or status chance.",
    status: "verified",
    sources: [`${WIKI}/Blood_Rush`, `${WIKI}/Weeping_Wounds`],
    notes: "20% base with True Steel and Blood Rush at 4×: 20% × (1 + 1.2 + 0.4 × 3) = 68%.",
  },
  comboNormalAttacks: {
    id: "combo-normal-attacks",
    summary: "The combo multiplier doesn't multiply normal attacks, only heavy attacks.",
    status: "verified",
    sources: [`${WIKI}/Melee_Combo`],
  },
  windUp: {
    id: "wind-up",
    summary:
      "Wind-up is the weapon's wind-up ÷ (1 + wind-up speed bonuses); attack speed doesn't change it.",
    status: "unverified",
    sources: [`${WIKI}/Melee#Wind_Up`],
    notes:
      "The wiki says attack speed doesn't shorten wind-up and there's no cap, but not the formula.",
  },
  slamDamage: {
    id: "slam-damage",
    summary:
      "Slams and slides scale with the weapon's damage and elemental mods like the normal attack; Slam Damage (Seismic Wave) multiplies slams on top.",
    status: "unverified",
    sources: [`${WIKI}/Melee#Slam_Damage`],
    notes:
      "The wiki confirms Slam Damage multiplies with Pressure Point. The slam, heavy slam and slide base damage comes from the data source, whose attack list sometimes gives other numbers.",
  },
  followThrough: {
    id: "follow-through",
    summary:
      "Each extra enemy hit by one swing takes follow-through × the previous one's damage; slams don't use it.",
    status: "verified",
    sources: [`${WIKI}/Melee#Follow_Through`],
    notes: "Skana (0.6) against 3 enemies deals 1 + 0.6 + 0.36 = 1.96 × its damage in total.",
  },

  // ── Riven mods (V0.6, step 5). Researched 2026-12-18 on the wiki's Riven Mods page.
  rivenTraits: {
    id: "riven-traits",
    summary:
      "A Riven has 2 or 3 bonuses and at most one curse, only from its weapon class's traits; some traits are bonus-only or curse-only.",
    status: "verified",
    sources: [`${WIKI}/Riven_Mods#Traits`],
    notes: "Rivens can't go in Exilus or stance slots. Polarity is Madurai, Vazarin or Naramon.",
  },
  rivenValues: {
    id: "riven-values",
    summary:
      "A trait rolls base × (rank + 1) ÷ 9 × 1.2 × the bonus or curse factor × 0.9 to 1.1; disposition no longer varies.",
    status: "verified",
    sources: [`${WIKI}/Riven_Mods#Attribute_Value_Formula`],
    notes:
      "Factors: 2 bonuses 0.99 (1.2375 with a curse, curse −0.495); 3 bonuses 0.75 (0.9375 with a curse, curse −0.75). Rifle Critical Chance, 2 bonuses, rank 8: 149.994 × 1.2 × 0.99 × 0.9 to 1.1 = 160.4% to 196.0%, as the wiki's table.",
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
