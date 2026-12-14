import type { Warframe } from "@cephalon-forge/shared";
import type { BuildCalculationResult } from "./types";

/*
 * The highest enemy level a build survives, as one exact number.
 *
 * "Survives" needs a fixed test to have an exact answer. Ours: stand still and take
 * HITS hits in a row from a Corrupted Heavy Gunner, with no healing and no abilities. The
 * number of hits is this site's choice (a few seconds under fire). The rest is from the
 * Warframe wiki, read 2026-12-14:
 *
 * - Enemy damage by level: https://wiki.warframe.com/w/Enemy_Level_Scaling
 *   1 + 0.015 × (level − base level)^1.55, the standard curve. (Grineer, Corpus and Techrot
 *   have their own. The page doesn't name the Corrupted among them.)
 * - The enemy: https://wiki.warframe.com/w/Corrupted_Heavy_Gunner (base level 8, 8 per shot)
 * - Armor reduces damage to Health by armor / (armor + 300), and not to Shields:
 *   https://wiki.warframe.com/w/Armor
 * - Shields take half damage: https://wiki.warframe.com/w/Shield (since Update 34)
 * - Rank 30 values: https://wiki.warframe.com/w/Module:Warframes/data
 */

export const LEVEL_TEST = { enemy: "Corrupted Heavy Gunner", hits: 30 };
const ENEMY = { baseLevel: 8, damage: 8 };
const LEVEL_CAP = 9999;

interface Gain {
  health: number;
  shields: number;
  armor: number;
}

const USUAL_GAIN: Gain = { health: 100, shields: 100, armor: 0 };

/** What Warframes gain from rank 0 to 30 where it isn't the usual amount, by family. */
const OTHER_GAINS: Record<string, Partial<Gain>> = {
  dante: { health: 90, shields: 90 },
  grendel: { health: 200, shields: 0 },
  hildryn: { shields: 500 },
  inaros: { health: 200, shields: 0 },
  kullervo: { health: 200, shields: 0, armor: 100 },
  lavos: { health: 200, armor: 100 },
  nezha: { shields: 50 },
  nidus: { shields: 0, armor: 100 },
  valkyr: { shields: 50 },
  xaku: { health: 90, shields: 90 },
};

export interface SurvivableLevel {
  level: number;
  /** Final values at rank 30, with the build's mods, arcanes and shards. */
  health: number;
  shields: number;
  armor: number;
  /** Damage of one hit at that level, before armor and shields reduce it. */
  hitDamage: number;
}

const hitDamage = (level: number) =>
  ENEMY.damage * (1 + 0.015 * Math.max(0, level - ENEMY.baseLevel) ** 1.55);

export function survivableLevel(
  warframe: Warframe,
  result: BuildCalculationResult,
): SurvivableLevel {
  const gain = { ...USUAL_GAIN, ...OTHER_GAINS[warframe.familyId] };
  const final = (stat: keyof Gain) => {
    const line = result.statLines.find((l) => l.statId === stat);
    const rank30 = warframe.baseStats[stat] + gain[stat];
    return Math.max(0, Math.round(rank30 * (1 + (line?.bonus ?? 0)) + (line?.flat ?? 0)));
  };
  const [health, shields, armor] = [final("health"), final("shields"), final("armor")];

  // All the damage it takes to get through both, before they reduce it.
  const toughness = shields * 2 + health * (1 + armor / 300);
  const survives = (level: number) => hitDamage(level) * LEVEL_TEST.hits <= toughness;
  let [low, high] = [1, LEVEL_CAP];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (survives(middle)) low = middle;
    else high = middle - 1;
  }
  return { level: low, health, shields, armor, hitDamage: Math.round(hitDamage(low)) };
}
