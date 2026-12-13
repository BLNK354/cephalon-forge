import { z } from "zod";

/**
 * Loose schemas for the raw WFCD records: only the fields we read, with the
 * rest passed through. If the source renames or retypes a field we rely on,
 * the import fails loudly instead of producing quietly wrong data.
 */

export const RawAbilitySchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
});

export const RawWarframeSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  passiveDescription: z.string().optional(),
  health: z.number(),
  shield: z.number(),
  armor: z.number(),
  power: z.number(),
  sprintSpeed: z.number().optional(),
  masteryReq: z.number().optional(),
  abilities: z.array(RawAbilitySchema),
  productCategory: z.string().optional(),
  type: z.string(),
  isPrime: z.boolean(),
  aura: z.union([z.string(), z.array(z.string())]).optional(),
  exilusPolarity: z.string().optional(),
  polarities: z.array(z.string()).optional(),
  vaulted: z.boolean().optional(),
  releaseDate: z.string().optional(),
  introduced: z.looseObject({ name: z.string() }).optional(),
  wikiaUrl: z.string().optional(),
  excludeFromCodex: z.boolean().optional(),
});

export const RawModSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  type: z.string(),
  polarity: z.string().optional(),
  rarity: z.string().optional(),
  baseDrain: z.number().optional(),
  fusionLimit: z.number().optional(),
  compatName: z.string().optional(),
  levelStats: z.array(z.looseObject({ stats: z.array(z.string()) })).optional(),
  isExilus: z.boolean().optional(),
  isUtility: z.boolean().optional(),
  isAugment: z.boolean().optional(),
  excludeFromCodex: z.boolean().optional(),
  wikiaUrl: z.string().optional(),
});

export const RawArcaneSchema = z.looseObject({
  uniqueName: z.string().min(1),
  name: z.string().min(1),
  /** Missing on a few unreleased entries. */
  type: z.string().optional(),
  rarity: z.string().optional(),
  levelStats: z.array(z.looseObject({ stats: z.array(z.string()) })).optional(),
  excludeFromCodex: z.boolean().optional(),
  wikiaUrl: z.string().optional(),
});

export type RawArcane = z.infer<typeof RawArcaneSchema>;
export type RawWarframe = z.infer<typeof RawWarframeSchema>;
export type RawAbility = z.infer<typeof RawAbilitySchema>;
export type RawMod = z.infer<typeof RawModSchema>;
