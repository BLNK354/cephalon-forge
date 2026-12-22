import type { Ability, Warframe, WarframeVariant } from "@cephalon-forge/shared";
import type { IssueLog } from "../issues";
import type { RawWarframe } from "../raw-schemas";
import { slugify, stripGameMarkup, uniqueNameTail } from "../text";
import { NECRAMECH_CATEGORY } from "./necramechs";

/** Only playable Warframes are in the V0.1 catalog. */
const PLAYABLE_CATEGORY = "Suits";

export interface WarframeNormalizeResult {
  warframes: Warframe[];
  abilities: Ability[];
  excluded: { name: string; reason: string }[];
}

function variantOf(raw: RawWarframe): WarframeVariant {
  if (/ Umbra$/.test(raw.name)) return "umbra";
  if (raw.isPrime) return "prime";
  return "normal";
}

function familyNameOf(name: string): string {
  return name.replace(/ (Prime|Umbra)$/, "");
}

export function normalizeWarframes(
  raws: RawWarframe[],
  dataset: string,
  log: IssueLog,
): WarframeNormalizeResult {
  const excluded: { name: string; reason: string }[] = [];
  const included: RawWarframe[] = [];

  for (const raw of raws) {
    // Necramechs are their own kind (normalizeNecramechs).
    if (raw.productCategory === NECRAMECH_CATEGORY) continue;
    if (raw.productCategory !== PLAYABLE_CATEGORY) {
      excluded.push({
        name: raw.name,
        reason: `productCategory is ${raw.productCategory ?? "missing"} (type ${raw.type}), not a playable Warframe`,
      });
      continue;
    }
    included.push(raw);
  }

  // Abilities are shared between variants (Saryn and Saryn Prime use the same
  // ability uniqueNames), so dedupe by uniqueName first, then assign ids.
  const abilityByUniqueName = new Map<string, { name: string; description: string }>();
  for (const raw of included) {
    for (const ability of raw.abilities) {
      const existing = abilityByUniqueName.get(ability.uniqueName);
      const description = stripGameMarkup(ability.description ?? "");
      if (existing && (existing.name !== ability.name || existing.description !== description)) {
        log.warn(
          "ABILITY_VARIANT_MISMATCH",
          `Ability ${ability.uniqueName} differs between Warframes ("${existing.name}" vs "${ability.name}"); kept the first.`,
        );
      }
      if (!existing)
        abilityByUniqueName.set(ability.uniqueName, { name: ability.name, description });
    }
  }

  const abilityIdByUniqueName = assignIds(
    [...abilityByUniqueName.entries()].map(([uniqueName, a]) => ({ uniqueName, name: a.name })),
  );

  const abilities: Ability[] = [...abilityByUniqueName.entries()].map(([uniqueName, a]) => ({
    id: abilityIdByUniqueName.get(uniqueName)!,
    name: a.name,
    description: a.description,
    source: { dataset, uniqueName },
  }));

  const warframes: Warframe[] = [];
  for (const raw of included) {
    const id = slugify(raw.name);
    const familyName = familyNameOf(raw.name);

    if (raw.masteryReq === undefined) {
      log.error("MISSING_FIELD", `${raw.name}: masteryReq missing`);
    }
    if (raw.sprintSpeed === undefined) {
      log.error("MISSING_FIELD", `${raw.name}: sprintSpeed missing`);
    }

    const aura = raw.aura === undefined ? [] : Array.isArray(raw.aura) ? raw.aura : [raw.aura];
    if (aura.length === 0) {
      log.warn("NO_AURA_POLARITY", `${raw.name}: source lists no aura polarity`);
    }
    if (aura.length > 1) {
      log.warn(
        "MULTIPLE_AURA_POLARITIES",
        `${raw.name}: source lists ${aura.length} aura polarities (${aura.join(", ")}); meaning unverified`,
      );
    }

    warframes.push({
      id,
      name: raw.name,
      familyId: slugify(familyName),
      familyName,
      variant: variantOf(raw),
      description: raw.description ?? "",
      passiveDescription: raw.passiveDescription ? stripGameMarkup(raw.passiveDescription) : null,
      baseStats: {
        health: raw.health,
        shields: raw.shield,
        armor: raw.armor,
        energy: raw.power,
        sprintSpeed: raw.sprintSpeed ?? 0,
      },
      masteryRequirement: raw.masteryReq ?? 0,
      abilityIds: raw.abilities.map((a) => abilityIdByUniqueName.get(a.uniqueName)!),
      polarities: {
        aura,
        exilus: raw.exilusPolarity ?? null,
        normal: raw.polarities ?? [],
      },
      isPrime: raw.isPrime,
      vaulted: raw.vaulted ?? null,
      releaseDate: raw.releaseDate ?? null,
      introducedIn: raw.introduced?.name ?? null,
      wikiUrl: raw.wikiaUrl ?? null,
      source: { dataset, uniqueName: raw.uniqueName },
    });
  }

  return { warframes, abilities, excluded };
}

/**
 * Gives each record an id from its name. When two different source records
 * share a name, both get the uniqueName tail appended so neither silently wins.
 */
export function assignIds(records: { uniqueName: string; name: string }[]): Map<string, string> {
  const byBase = new Map<string, string[]>();
  for (const r of records) {
    const base = slugify(r.name);
    byBase.set(base, [...(byBase.get(base) ?? []), r.uniqueName]);
  }
  const ids = new Map<string, string>();
  for (const r of records) {
    const base = slugify(r.name);
    const clash = (byBase.get(base)?.length ?? 0) > 1;
    ids.set(r.uniqueName, clash ? `${base}-${uniqueNameTail(r.uniqueName)}` : base);
  }
  return ids;
}
