import type { Mod } from "@cephalon-forge/shared";

/**
 * Calculation metadata: which source effect lines the engine understands.
 * A line must match a pattern exactly (whole line), so conditional text like
 * "Restoring health … grants +30% Ability Strength for 10s." is never counted.
 */
export type StatId =
  | "abilityStrength"
  | "abilityDuration"
  | "abilityEfficiency"
  | "abilityRange"
  | "health"
  | "shields"
  | "energy"
  | "armor"
  | "sprintSpeed"
  | "flightSpeed"
  | "kdriveSpeed"
  | "kdriveBoostSpeed"
  | "kdriveJumpHeight"
  | "jumpChargeTime"
  | "arcaneRevives";

const NUMBER = String.raw`([+-]?\d+(?:\.\d+)?)`;

const PATTERNS: { stat: StatId; kind?: "flat"; regex: RegExp }[] = [
  { stat: "abilityStrength", regex: new RegExp(`^${NUMBER}% Ability Strength$`) },
  { stat: "abilityDuration", regex: new RegExp(`^${NUMBER}% Ability Duration$`) },
  { stat: "abilityEfficiency", regex: new RegExp(`^${NUMBER}% Ability Efficiency$`) },
  { stat: "abilityRange", regex: new RegExp(`^${NUMBER}% Ability Range$`) },
  { stat: "health", regex: new RegExp(`^${NUMBER}% Health$`) },
  { stat: "shields", regex: new RegExp(`^${NUMBER}% Shield Capacity$`) },
  { stat: "energy", regex: new RegExp(`^${NUMBER}% Energy Max$`) },
  { stat: "armor", regex: new RegExp(`^${NUMBER}% Armor$`) },
  { stat: "sprintSpeed", regex: new RegExp(`^${NUMBER}% Sprint Speed$`) },
  // Archwings (Hyperion Thrusters).
  { stat: "flightSpeed", regex: new RegExp(`^${NUMBER}% Flight Speed$`) },
  // K-Drives (Extreme Velocity, Nitro Boost, Venerdo Hoverdrive, Pop Top).
  { stat: "kdriveSpeed", regex: new RegExp(`^${NUMBER}% K-Drive Speed$`) },
  { stat: "kdriveBoostSpeed", regex: new RegExp(`^${NUMBER}% K-Drive Boost Speed$`) },
  { stat: "kdriveJumpHeight", regex: new RegExp(`^${NUMBER}% K-Drive Jump Height$`) },
  { stat: "jumpChargeTime", regex: new RegExp(`^${NUMBER}% Jump Charge Time$`) },
  // Flat amounts (Archon Shards and arcanes).
  { stat: "health", kind: "flat", regex: new RegExp(`^${NUMBER} Health$`) },
  { stat: "shields", kind: "flat", regex: new RegExp(`^${NUMBER} Shield Capacity$`) },
  { stat: "energy", kind: "flat", regex: new RegExp(`^${NUMBER} Energy Max$`) },
  { stat: "armor", kind: "flat", regex: new RegExp(`^${NUMBER} Armor$`) },
  { stat: "arcaneRevives", kind: "flat", regex: new RegExp(`^${NUMBER} Arcane Revive$`) },
];

export interface ParsedEffect {
  stat: StatId;
  /** percent: a multiplier bonus. flat: an amount added after every percent bonus. */
  kind: "percent" | "flat";
  /** Percent as a fraction ("+30%" → 0.3); flat as is ("+150" → 150). */
  value: number;
  text: string;
}

export function parseEffectLine(line: string): ParsedEffect | null {
  const text = line.trim();
  for (const { stat, kind = "percent", regex } of PATTERNS) {
    const m = regex.exec(text);
    if (!m) continue;
    const n = Number(m[1]);
    return { stat, kind, value: kind === "flat" ? n : n / 100, text };
  }
  return null;
}

export interface TextEffects {
  effects: ParsedEffect[];
  /** Effect lines the engine doesn't calculate. */
  unsupported: string[];
}

/** Splits effect text into lines the engine calculates and lines it doesn't. */
export function parseEffects(lines: string[] | null | undefined): TextEffects {
  if (!lines) return { effects: [], unsupported: ["(no effect text in the data source)"] };
  const effects: ParsedEffect[] = [];
  const unsupported: string[] = [];
  for (const line of lines) {
    const parsed = parseEffectLine(line);
    if (parsed) effects.push(parsed);
    else unsupported.push(line);
  }
  return { effects, unsupported };
}

/** Effects of a mod or arcane at a rank, from the source's per-rank effect text. */
export function rankEffects(
  item: { rankDescriptions: string[][] | null },
  rank: number,
): TextEffects {
  return parseEffects(item.rankDescriptions?.[rank]);
}

/**
 * Name prefixes of mod sets whose set bonus we don't calculate. Our list,
 * from well-known sets; the v1 data doesn't carry set membership.
 */
const MOD_SET_PREFIXES =
  /^(Umbral|Augur|Gladiator|Vigilante|Hunter|Carnis|Jugulus|Saxum|Mecha|Synth|Tek|Strain|Sacrificial|Amar's|Boreal's|Nira's)\b/;

export function isLikelySetMod(mod: Pick<Mod, "name">): boolean {
  return MOD_SET_PREFIXES.test(mod.name);
}
