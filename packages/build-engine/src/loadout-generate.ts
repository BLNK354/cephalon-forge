import type {
  BuildConfiguration,
  BuildGoal,
  LoadoutGoal,
  LoadoutSlot,
  WeaponBuildGoal,
  WeaponSlot,
} from "@cephalon-forge/shared";
import {
  calculateArchwingBuild,
  calculateNecramechBuild,
  createArchwingConfiguration,
  createNecramechConfiguration,
  type ArchwingCatalog,
  type NecramechCatalog,
} from "./archwing";
import {
  makeArchwingBuilds,
  makeNecramechBuilds,
  type ArchwingBuildGoal,
  type NecramechBuildGoal,
} from "./archwing-generate";
import { calculateBuild } from "./calculate";
import {
  calculateCompanionBuild,
  createCompanionConfiguration,
  type CompanionCatalog,
} from "./companion";
import { makeCompanionBuilds, type CompanionBuildGoal } from "./companion-generate";
import { createConfiguration } from "./configuration";
import { makeBuilds } from "./generate";
import { loadoutSlotTakes, type LoadoutCatalogs } from "./loadout";
import type { BuildIssue } from "./types";
import { calculateWeaponBuild, createWeaponConfiguration } from "./weapon";
import { makeWeaponBuilds } from "./weapon-generate";

/*
 * Making a whole loadout for one goal (V0.6, step 12). Each loadout goal stands for one goal
 * per piece, from the makers that already exist, with the reason in the player's words. The
 * pieces are made one by one, each the best its own maker finds within the Forma limit;
 * the loadout's notes then say how they work together.
 */

interface GoalPlan {
  warframe: BuildGoal;
  weapons: WeaponBuildGoal;
  companion: CompanionBuildGoal;
  archwing: ArchwingBuildGoal;
  necramech: NecramechBuildGoal;
  why: {
    warframe: string;
    weapons: string;
    companion: string;
    archwing: string;
    necramech: string;
  };
}

/** This site's own table: which goal each piece gets for a loadout goal, and why. */
export const LOADOUT_GOAL_PLANS: Record<LoadoutGoal, GoalPlan> = {
  general: {
    warframe: "general",
    weapons: "sustained",
    companion: "survival",
    archwing: "survival",
    necramech: "survival",
    why: {
      warframe: "All-round: a bit of everything the Warframe does.",
      weapons: "Sustained damage: steady damage over a fight, counting reloads.",
      companion: "Survival: a companion that stays up keeps helping.",
      archwing: "Survival: an Archwing that stays up through the mission.",
      necramech: "Survival: Health, Shields and Armor to stay in the fight.",
    },
  },
  survival: {
    warframe: "tank",
    weapons: "sustained",
    companion: "survival",
    archwing: "survival",
    necramech: "survival",
    why: {
      warframe: "Tank: the most Health, Shields, Armor and damage reduction it can get.",
      weapons: "Sustained damage: long fights need damage that keeps going through reloads.",
      companion: "Survival: a companion that doesn't go down keeps its help coming.",
      archwing: "Survival: the most Health, Shields and Armor it can get.",
      necramech: "Survival: Health, Shields and Armor to stay in the fight.",
    },
  },
  "weapon-damage": {
    warframe: "weapon-platform",
    weapons: "sustained",
    companion: "survival",
    archwing: "survival",
    necramech: "survival",
    why: {
      warframe: "Weapon platform: the Warframe's buffs go to the weapons.",
      weapons: "Sustained damage: the most damage over a fight, counting reloads.",
      companion: "Survival: the companion stays up and out of the way.",
      archwing: "Survival: the arch weapons do the work while the Archwing stays up.",
      necramech: "Survival: Health, Shields and Armor to stay in the fight.",
    },
  },
  "ability-damage": {
    warframe: "nuke",
    weapons: "comfort",
    companion: "support",
    archwing: "abilities",
    necramech: "abilities",
    why: {
      warframe: "Nuke: abilities do the killing.",
      weapons: "Comfort: the weapons back the abilities up, so they're made easy to use.",
      companion: "Support: help such as picking up loot while abilities do the work.",
      archwing: "Abilities: Strength, Range, Duration and Efficiency for its abilities.",
      necramech: "Abilities: Strength, Range, Duration and Efficiency for its abilities.",
    },
  },
  farming: {
    warframe: "farming",
    weapons: "comfort",
    companion: "support",
    archwing: "abilities",
    necramech: "abilities",
    why: {
      warframe: "Farming: more loot from what it kills.",
      weapons: "Comfort: easy weapons for clearing rooms quickly.",
      companion: "Support: help such as Vacuum, which picks up the loot.",
      archwing: "Abilities: its abilities clear groups of enemies.",
      necramech: "Abilities: Strength, Range, Duration and Efficiency for its abilities.",
    },
  },
  speed: {
    warframe: "speed",
    weapons: "burst",
    companion: "support",
    archwing: "speed",
    necramech: "survival",
    why: {
      warframe: "Speed: moving through the mission fast.",
      weapons: "Burst damage: kill quickly and move on.",
      companion: "Support: help such as picking up loot on the way.",
      archwing: "Speed: flying through the mission fast.",
      necramech: "Survival: Health, Shields and Armor to stay in the fight.",
    },
  },
  endurance: {
    warframe: "endurance",
    weapons: "sustained",
    companion: "survival",
    archwing: "survival",
    necramech: "survival",
    why: {
      warframe: "Endurance: built to last through long missions.",
      weapons: "Sustained damage: damage that keeps up over a long run.",
      companion: "Survival: a companion that lasts the whole run.",
      archwing: "Survival: an Archwing that lasts the whole run.",
      necramech: "Survival: Health, Shields and Armor to stay in the fight.",
    },
  },
};

export interface MadeLoadoutPiece {
  slot: LoadoutSlot;
  kind: "warframe" | WeaponSlot | "companion" | "archwing" | "necramech";
  itemId: string;
  /** The goal this piece was made for (a Warframe, weapon or companion goal). */
  goal: string;
  why: string;
  configuration: BuildConfiguration;
  forma: number;
  valid: boolean;
  errors: BuildIssue[];
  warnings: BuildIssue[];
}

export interface MadeLoadout {
  pieces: MadeLoadoutPiece[];
  /** Items that couldn't be made, with why. */
  skipped: { slot: LoadoutSlot; itemId: string; reason: string }[];
}

export interface MakeLoadoutOptions {
  maxForma: number;
}

/**
 * Makes one build per item for the loadout goal. Empty arcane slots are filled with this
 * site's picks; Archon Shards are left empty, since not every player has them.
 */
export function makeLoadout(
  items: Partial<Record<LoadoutSlot, string>>,
  catalogs: LoadoutCatalogs,
  goal: LoadoutGoal,
  gameDataVersion: string,
  options: MakeLoadoutOptions,
): MadeLoadout {
  const plan = LOADOUT_GOAL_PLANS[goal];
  const maxForma = Math.max(0, Math.floor(options.maxForma));
  const pieces: MadeLoadoutPiece[] = [];
  const skipped: MadeLoadout["skipped"] = [];

  const warframeId = items.warframe;
  if (warframeId) {
    const warframe = catalogs.engine.warframes.get(warframeId);
    const input = warframe && {
      warframeId,
      gameDataVersion,
      configuration: createConfiguration(warframe),
    };
    const made =
      input && makeBuilds(input, catalogs.engine, plan.warframe, { maxForma, arcanes: true })[0];
    if (input && made) {
      const result = calculateBuild(
        { ...input, configuration: made.configuration },
        catalogs.engine,
      );
      pieces.push({
        slot: "warframe",
        kind: "warframe",
        itemId: warframeId,
        goal: plan.warframe,
        why: plan.why.warframe,
        configuration: made.configuration,
        forma: made.forma,
        valid: result.valid,
        errors: result.errors,
        warnings: result.warnings,
      });
    } else skipped.push({ slot: "warframe", itemId: warframeId, reason: "Not a Warframe." });
  }

  for (const slot of [
    "primary",
    "secondary",
    "melee",
    "heavyWeapon",
    "companionWeapon",
    "archGun",
    "archMelee",
  ] as const) {
    const weaponId = items[slot];
    if (!weaponId) continue;
    const weapon = catalogs.weapon.weapons.get(weaponId);
    if (!weapon || !loadoutSlotTakes(slot, weapon)) {
      skipped.push({ slot, itemId: weaponId, reason: "That weapon doesn't go in this slot." });
      continue;
    }
    const input = {
      weaponId,
      gameDataVersion,
      configuration: createWeaponConfiguration(weapon),
      ...(slot === "heavyWeapon" ? { heavyWeapon: true } : {}),
    };
    const made = makeWeaponBuilds(input, catalogs.weapon, plan.weapons, {
      maxForma,
      arcanes: true,
    })[0];
    if (!made) {
      skipped.push({ slot, itemId: weaponId, reason: "No build could be made for it." });
      continue;
    }
    const result = calculateWeaponBuild(
      { ...input, configuration: made.configuration },
      catalogs.weapon,
    );
    pieces.push({
      slot,
      kind: weapon.slot,
      itemId: weaponId,
      goal: plan.weapons,
      why: plan.why.weapons,
      configuration: made.configuration,
      forma: made.forma,
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
    });
  }

  const companionId = items.companion;
  if (companionId) {
    const companion = catalogs.companion.companions.get(companionId);
    if (companion) {
      const piece = makeCompanionPiece(
        companionId,
        catalogs.companion,
        plan,
        gameDataVersion,
        maxForma,
      );
      if (piece) pieces.push(piece);
      else
        skipped.push({
          slot: "companion",
          itemId: companionId,
          reason: "No build could be made for it.",
        });
    } else skipped.push({ slot: "companion", itemId: companionId, reason: "Not a companion." });
  }

  const archwingId = items.archwing;
  if (archwingId) {
    const piece = catalogs.archwing.archwings.has(archwingId)
      ? makeArchwingPiece(archwingId, catalogs.archwing, plan, gameDataVersion, maxForma)
      : null;
    if (piece) pieces.push(piece);
    else
      skipped.push({
        slot: "archwing",
        itemId: archwingId,
        reason: catalogs.archwing.archwings.has(archwingId)
          ? "No build could be made for it."
          : "Not an Archwing.",
      });
  }

  const necramechId = items.necramech;
  if (necramechId) {
    const piece = catalogs.necramech.necramechs.has(necramechId)
      ? makeNecramechPiece(necramechId, catalogs.necramech, plan, gameDataVersion, maxForma)
      : null;
    if (piece) pieces.push(piece);
    else
      skipped.push({
        slot: "necramech",
        itemId: necramechId,
        reason: catalogs.necramech.necramechs.has(necramechId)
          ? "No build could be made for it."
          : "Not a Necramech.",
      });
  }

  return { pieces, skipped };
}

function makeNecramechPiece(
  necramechId: string,
  catalog: NecramechCatalog,
  plan: GoalPlan,
  gameDataVersion: string,
  maxForma: number,
): MadeLoadoutPiece | null {
  const necramech = catalog.necramechs.get(necramechId)!;
  const input = {
    necramechId,
    gameDataVersion,
    configuration: createNecramechConfiguration(necramech),
  };
  const made = makeNecramechBuilds(input, catalog, plan.necramech, { maxForma })[0];
  if (!made) return null;
  const result = calculateNecramechBuild({ ...input, configuration: made.configuration }, catalog);
  return {
    slot: "necramech",
    kind: "necramech",
    itemId: necramechId,
    goal: plan.necramech,
    why: plan.why.necramech,
    configuration: made.configuration,
    forma: made.forma,
    valid: result.valid,
    errors: result.errors,
    warnings: result.warnings,
  };
}

function makeArchwingPiece(
  archwingId: string,
  catalog: ArchwingCatalog,
  plan: GoalPlan,
  gameDataVersion: string,
  maxForma: number,
): MadeLoadoutPiece | null {
  const archwing = catalog.archwings.get(archwingId)!;
  const input = {
    archwingId,
    gameDataVersion,
    configuration: createArchwingConfiguration(archwing),
  };
  const made = makeArchwingBuilds(input, catalog, plan.archwing, { maxForma })[0];
  if (!made) return null;
  const result = calculateArchwingBuild({ ...input, configuration: made.configuration }, catalog);
  return {
    slot: "archwing",
    kind: "archwing",
    itemId: archwingId,
    goal: plan.archwing,
    why: plan.why.archwing,
    configuration: made.configuration,
    forma: made.forma,
    valid: result.valid,
    errors: result.errors,
    warnings: result.warnings,
  };
}

function makeCompanionPiece(
  companionId: string,
  catalog: CompanionCatalog,
  plan: GoalPlan,
  gameDataVersion: string,
  maxForma: number,
): MadeLoadoutPiece | null {
  const companion = catalog.companions.get(companionId)!;
  const input = {
    companionId,
    gameDataVersion,
    configuration: createCompanionConfiguration(companion, catalog.companionParts.values()),
  };
  const made = makeCompanionBuilds(input, catalog, plan.companion, {
    maxForma,
    chooseParts: true,
  })[0];
  if (!made) return null;
  const result = calculateCompanionBuild({ ...input, configuration: made.configuration }, catalog);
  return {
    slot: "companion",
    kind: "companion",
    itemId: companionId,
    goal: plan.companion,
    why: plan.why.companion,
    configuration: made.configuration,
    forma: made.forma,
    valid: result.valid,
    errors: result.errors,
    warnings: result.warnings,
  };
}
