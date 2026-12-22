export * from "./types";
export {
  CALCULATION_VERSION,
  COMPANION_CALCULATION_VERSION,
  ARCHWING_CALCULATION_VERSION,
  NECRAMECH_CALCULATION_VERSION,
  WEAPON_CALCULATION_VERSION,
} from "./version";
export {
  archwingSlotLayout,
  archwingSlotProblem,
  calculateArchwingBuild,
  calculateNecramechBuild,
  calculateVehicleBuild,
  createArchwingConfiguration,
  createNecramechConfiguration,
  createVehicleConfiguration,
  necramechSlotLayout,
  vehicleCatalog,
  vehicleSlotLayout,
  vehicleSlotProblem,
  VEHICLES,
  type NecramechCalculationResult,
  type NecramechCatalog,
  type NecramechEngineInput,
  type VehicleCalculationResult,
  type VehicleCatalog,
  type VehicleEngineInput,
  type VehicleKind,
  type VehicleSpec,
  type ArchwingCalculationResult,
  type ArchwingCatalog,
  type ArchwingEngineInput,
  type ArchwingSlotDefinition,
  type ArchwingSlotResult,
  type ArchwingStatId,
  type ArchwingStatLine,
} from "./archwing";
export {
  ARCHWING_GOALS,
  ARCHWING_GOAL_RULES,
  archwingEffectiveHealth,
  makeArchwingBuilds,
  makeNecramechBuilds,
  makeVehicleBuilds,
  NECRAMECH_GOALS,
  NECRAMECH_GOAL_RULES,
  scoreArchwingGoals,
  scoreArchwingResult,
  scoreNecramechGoals,
  scoreNecramechResult,
  scoreVehicleGoals,
  scoreVehicleResult,
  VEHICLE_GOALS,
  type NecramechBuildGoal,
  type VehicleBuildGoal,
  type ArchwingBuildGoal,
  type ArchwingGoalScore,
  type ArchwingGoalScores,
  type ArchwingScorePart,
  type MadeArchwingBuild,
  type MakeArchwingBuildsOptions,
} from "./archwing-generate";
export {
  calculateCompanionBuild,
  chosenCompanionParts,
  companionRank30Stats,
  companionSlotLayout,
  companionSlotProblem,
  createCompanionConfiguration,
  defaultModularConfiguration,
  SENTINEL_RANK_30_MULTIPLIER,
  type CompanionCalculationResult,
  type CompanionCatalog,
  type CompanionEngineInput,
  type CompanionPrecept,
  type CompanionSlotDefinition,
  type CompanionSlotResult,
  type CompanionStatId,
  type CompanionStatLine,
  type ModularConfiguration,
} from "./companion";
export {
  asHeavyWeapon,
  EQUIPMENT_KINDS,
  WEAPON_ARCANE_SLOTS,
  equipmentKindOf,
  hasBuiltInCatalyst,
  hasExilusSlot,
  hasStanceSlot,
  weaponArcaneSlots,
  type EquipmentKind,
  type EquipmentKindInfo,
} from "./equipment";
export {
  assembleModularWeapon,
  defaultWeaponParts,
  MODULAR_ARCANE_SLOT,
  type ModularWeaponResult,
  type WeaponPartsConfiguration,
} from "./modular-weapon";
export {
  calculateWeaponBuild,
  createWeaponConfiguration,
  isWeaponModPickable,
  weaponSlotLayout,
  weaponSlotProblem,
  DAMAGE_CONDITIONS,
  MAX_COMBO_MULTIPLIER,
  type AuraWeaponEffects,
  type MeleeNumbers,
  type WeaponCatalog,
  type WeaponEngineInput,
  type WeaponCalculationResult,
  type WeaponDamageNumbers,
  type WeaponSlotDefinition,
  type WeaponSlotKind,
  type WeaponSlotResult,
  type WeaponStatLine,
  type WeaponStats,
} from "./weapon";
export {
  scoreWeaponGoals,
  scoreWeaponResult,
  weaponBaseline,
  SCORE_COMBO,
  WEAPON_GOAL_RULES,
  type WeaponGoalRule,
  type WeaponGoalScore,
  type WeaponGoalScores,
  type WeaponScoreMeasure,
  type WeaponScorePart,
} from "./weapon-score";
export {
  makeWeaponBuilds,
  WEAPON_ARCANE_PICKS,
  type MadeWeaponBuild,
  type MakeWeaponBuildsOptions,
} from "./weapon-generate";
export { modDamage, combine, type DamageBonuses, type ModdedDamage } from "./weapon-damage";
export {
  parseWeaponEffectLine,
  weaponRankEffects,
  type WeaponEffect,
  type WeaponStatId,
} from "./weapon-effects";
export { calculateBuild } from "./calculate";
export { ARCANE_SLOTS, SHARD_SLOTS } from "./extras";
export { slotLayout, NORMAL_SLOT_COUNT, type SlotDefinition, type SlotKind } from "./slots";
export {
  modDrain,
  auraBonus,
  normalizeSlotPolarity,
  formaKindFor,
  SETTABLE_POLARITIES,
  STANDARD_POLARITIES,
  UMBRA,
  UNIVERSAL,
  type FormaKind,
  type SlotRelation,
} from "./polarity";
export { countForma, type FormaCount } from "./forma";
export { modFamily } from "./families";
export { NOT_IN_GAME_MOD_IDS, playerMods } from "./variants";
export { slotCompatibility, isPickable } from "./compatibility";
export { RULES, EXILUS_UNCONFIRMED, type GameRule, type RuleStatus } from "./rules/registry";
export {
  createConfiguration,
  moveArcane,
  moveMod,
  moveShard,
  setMod,
  setRank,
  setPolarity,
  setReactor,
  setArcane,
  setShard,
} from "./configuration";
export {
  parseEffectLine,
  rankEffects,
  isLikelySetMod,
  type StatId,
  type ParsedEffect,
} from "./effects";
export { calculateStats, STAT_DEFINITIONS } from "./stats";
export { DATA_INTEGRITY_ERRORS, blockingSaveErrors } from "./save-checks";
export {
  compareBuilds,
  compareWeaponItems,
  type BuildComparison,
  type ComparedItem,
  type ItemComparison,
  type StatComparison,
} from "./compare";
export {
  GOAL_RULES,
  scoreBuild,
  scoreGoals,
  type GoalRule,
  type GoalScore,
  type GoalScores,
  type ScorePart,
} from "./score";
export { LEVEL_TEST, survivableLevel, type SurvivableLevel } from "./level";
export { explainItem, type ItemExplanation } from "./explain";
export { suggestMods, type ModSuggestion, type ModSuggestions } from "./suggest";
export {
  makeBuilds,
  arrangeMods,
  ARCANE_PICKS,
  type MadeBuild,
  type MakeBuildsOptions,
  type ShardChoice,
} from "./generate";
export {
  remixBuild,
  KEEP_POINTS,
  REMIX_KINDS,
  type RemixChange,
  type RemixedBuild,
  type RemixKind,
  type RemixNumbers,
  type RemixOptions,
  type RemovedReason,
} from "./remix";
export {
  countPlayerBuilds,
  countPlayerWeaponBuilds,
  buildWeight,
  COMMUNITY_RULES,
  PLAYER_BONUS,
  playerRule,
  ABILITY_STATS,
  type AbilityStat,
  type CountableBuild,
  type GoalStats,
  type ItemShare,
  type ShardShare,
  type WarframeStats,
  type CountableWeaponBuild,
  type WeaponGoalStats,
  type WeaponPlayerStats,
} from "./community";
export {
  RIVEN_STATS,
  RIVEN_DISPOSITION,
  checkRiven,
  formatRivenValue,
  isRivenBonus,
  rivenClass,
  rivenEffects,
  rivenFactor,
  rivenLabel,
  rivenStat,
  rivenStatsFor,
  rivenValueRange,
  type RivenClass,
  type RivenStatDefinition,
  type RivenUnit,
} from "./riven";
export {
  COMPANION_GOALS,
  COMPANION_PICKS,
  companionEffectiveHealth,
  makeCompanionBuilds,
  scoreCompanionGoals,
  scoreCompanionResult,
  type CompanionBuildGoal,
  type CompanionGoalScore,
  type CompanionGoalScores,
  type CompanionPick,
  type CompanionScorePart,
  type MadeCompanionBuild,
  type MakeCompanionBuildsOptions,
} from "./companion-generate";
export {
  auraWeaponEffects,
  companionCanCarry,
  loadoutSlotTakes,
  summarizeLoadout,
  DAMAGE_SHARE,
  LEAN_THRESHOLD,
  type LoadoutCatalogs,
  type LoadoutInput,
  type LoadoutNote,
  type LoadoutSummary,
  type LoadoutWeaponSlot,
  type LoadoutWeaponSummary,
  type WeaponLean,
} from "./loadout";
export {
  LOADOUT_GOAL_PLANS,
  makeLoadout,
  type MadeLoadout,
  type MadeLoadoutPiece,
  type MakeLoadoutOptions,
} from "./loadout-generate";
