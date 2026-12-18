import type { Mod } from "@cephalon-forge/shared";
import { RULES, type RuleKey } from "./rules/registry";

/** Polarities a player can put on a slot, and which Forma sets each. */
export const STANDARD_POLARITIES = [
  "madurai",
  "vazarin",
  "naramon",
  "zenurik",
  "unairu",
  "penjaga",
] as const;
export const UMBRA = "umbra";
export const UNIVERSAL = "universal";

export type FormaKind = "forma" | "umbra-forma" | "omni-forma";

export const SETTABLE_POLARITIES = [...STANDARD_POLARITIES, UMBRA, UNIVERSAL] as const;

export function formaKindFor(polarity: string): FormaKind {
  if (polarity === UMBRA) return "umbra-forma";
  if (polarity === UNIVERSAL) return "omni-forma";
  return "forma";
}

/**
 * The source writes the Universal ("Any") aura polarity as "aura" on Dante,
 * Jade and Protea. Normalize both spellings to "universal".
 */
export function normalizeSlotPolarity(polarity: string | null | undefined): string | null {
  if (!polarity) return null;
  return polarity === "aura" ? UNIVERSAL : polarity;
}

export type SlotRelation = "none" | "match" | "mismatch" | "universal" | "special";

export interface DrainResult {
  /** Positive: capacity used. Negative: capacity added (aura). */
  drain: number;
  relation: SlotRelation;
  rules: RuleKey[];
}

/** The fields drain depends on, shared by Warframe and weapon mods. */
export type DrainMod = Pick<Mod, "baseDrain" | "polarity">;

function relationOf(slot: string | null, mod: DrainMod): SlotRelation {
  if (mod.polarity === "universal" || mod.polarity === "aura") return "special";
  if (slot === null) return "none";
  if (slot === UNIVERSAL) return "universal";
  return slot === mod.polarity ? "match" : "mismatch";
}

/** Capacity cost of a normal or Exilus mod at a rank in a slot of the given polarity. */
export function modDrain(mod: DrainMod, rank: number, slotPolarity: string | null): DrainResult {
  const raw = mod.baseDrain + rank;
  const relation = relationOf(slotPolarity, mod);
  const rules: RuleKey[] = ["modDrain"];

  switch (relation) {
    case "none":
      return { drain: raw, relation, rules: [...rules, "noPolarity"] };
    case "special":
      return { drain: raw, relation, rules: [...rules, "specialModPolarity"] };
    case "universal":
      return {
        drain: mod.polarity === UMBRA ? raw : Math.ceil(raw / 2),
        relation,
        rules: [...rules, "universalPolarity"],
      };
    case "match":
      return { drain: Math.ceil(raw / 2), relation, rules: [...rules, "matchingPolarity"] };
    case "mismatch": {
      const cross = slotPolarity === UMBRA || mod.polarity === UMBRA;
      return {
        drain: Math.round(raw * 1.25),
        relation,
        rules: [
          ...rules,
          "mismatchedPolarity",
          ...(cross ? (["umbraCrossPolarity"] as const) : []),
        ],
      };
    }
  }
}

/** Capacity added by an aura mod (returned as a negative drain). */
export function auraBonus(mod: DrainMod, rank: number, slotPolarity: string | null): DrainResult {
  const raw = Math.abs(mod.baseDrain) + rank;
  const relation = relationOf(slotPolarity, mod);
  const rules: RuleKey[] = ["auraBonus"];

  switch (relation) {
    case "none":
      return { drain: -raw, relation, rules: [...rules, "noPolarity"] };
    case "special":
      return { drain: -raw, relation, rules: [...rules, "specialModPolarity"] };
    case "universal":
      return { drain: -raw * 2, relation, rules: [...rules, "universalAura"] };
    case "match":
      return { drain: -raw * 2, relation, rules };
    case "mismatch":
      return { drain: -Math.floor(raw * 0.8), relation, rules: [...rules, "auraMismatch"] };
  }
}

export function ruleStatus(key: RuleKey) {
  return RULES[key].status;
}
