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
  | "sprintSpeed";

const NUMBER = String.raw`([+-]?\d+(?:\.\d+)?)`;

const PATTERNS: { stat: StatId; regex: RegExp }[] = [
  { stat: "abilityStrength", regex: new RegExp(`^${NUMBER}% Ability Strength$`) },
  { stat: "abilityDuration", regex: new RegExp(`^${NUMBER}% Ability Duration$`) },
  { stat: "abilityEfficiency", regex: new RegExp(`^${NUMBER}% Ability Efficiency$`) },
  { stat: "abilityRange", regex: new RegExp(`^${NUMBER}% Ability Range$`) },
  { stat: "health", regex: new RegExp(`^${NUMBER}% Health$`) },
  { stat: "shields", regex: new RegExp(`^${NUMBER}% Shield Capacity$`) },
  { stat: "energy", regex: new RegExp(`^${NUMBER}% Energy Max$`) },
  { stat: "armor", regex: new RegExp(`^${NUMBER}% Armor$`) },
  { stat: "sprintSpeed", regex: new RegExp(`^${NUMBER}% Sprint Speed$`) },
];

export interface ParsedEffect {
  stat: StatId;
  /** As a fraction: "+30%" → 0.3. */
  value: number;
  text: string;
}

export function parseEffectLine(line: string): ParsedEffect | null {
  const text = line.trim();
  for (const { stat, regex } of PATTERNS) {
    const m = regex.exec(text);
    if (m) return { stat, value: Number(m[1]) / 100, text };
  }
  return null;
}

export interface ModEffects {
  effects: ParsedEffect[];
  /** Effect lines the engine doesn't calculate. */
  unsupported: string[];
}

/** Effects of a mod at a rank, from the source's per-rank effect text. */
export function modEffects(mod: Mod, rank: number): ModEffects {
  const lines = mod.rankDescriptions?.[rank];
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

/**
 * Name prefixes of mod sets whose set bonus we don't calculate. Our list,
 * from well-known sets; the v1 data doesn't carry set membership.
 */
const MOD_SET_PREFIXES =
  /^(Umbral|Augur|Gladiator|Vigilante|Hunter|Carnis|Jugulus|Saxum|Mecha|Synth|Tek|Strain|Sacrificial|Amar's|Boreal's|Nira's)\b/;

export function isLikelySetMod(mod: Pick<Mod, "name">): boolean {
  return MOD_SET_PREFIXES.test(mod.name);
}
