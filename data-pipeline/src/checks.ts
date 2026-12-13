import {
  AbilityListSchema,
  ArcaneListSchema,
  KNOWN_POLARITIES,
  ModListSchema,
  ShardListSchema,
  WarframeListSchema,
  type Ability,
  type Arcane,
  type Mod,
  type Shard,
  type Warframe,
} from "@cephalon-forge/shared";
import type { IssueLog } from "./issues";

export interface Catalog {
  warframes: Warframe[];
  abilities: Ability[];
  mods: Mod[];
  arcanes: Arcane[];
  shards: Shard[];
}

/** Schema, duplicate, reference and vocabulary checks on a normalized catalog. */
export function checkCatalog(catalog: Catalog, log: IssueLog): void {
  const schemaChecks = [
    ["warframes", WarframeListSchema.safeParse(catalog.warframes)],
    ["abilities", AbilityListSchema.safeParse(catalog.abilities)],
    ["mods", ModListSchema.safeParse(catalog.mods)],
    ["arcanes", ArcaneListSchema.safeParse(catalog.arcanes)],
    ["shards", ShardListSchema.safeParse(catalog.shards)],
  ] as const;
  for (const [name, result] of schemaChecks) {
    if (!result.success) {
      for (const issue of result.error.issues.slice(0, 20)) {
        log.error("SCHEMA", `${name}[${issue.path.join(".")}]: ${issue.message}`);
      }
    }
  }

  for (const [name, list] of Object.entries(catalog) as [string, { id: string }[]][]) {
    const seen = new Set<string>();
    for (const { id } of list) {
      if (seen.has(id)) log.error("DUPLICATE_ID", `${name}: duplicate id "${id}"`);
      seen.add(id);
    }
  }

  for (const [name, list] of Object.entries(catalog) as [
    string,
    { source: { uniqueName: string } }[],
  ][]) {
    const seen = new Set<string>();
    for (const { source } of list) {
      if (seen.has(source.uniqueName)) {
        log.error("DUPLICATE_SOURCE", `${name}: uniqueName ${source.uniqueName} appears twice`);
      }
      seen.add(source.uniqueName);
    }
  }

  const abilityIds = new Set(catalog.abilities.map((a) => a.id));
  const warframeIds = new Set(catalog.warframes.map((w) => w.id));

  for (const w of catalog.warframes) {
    for (const abilityId of w.abilityIds) {
      if (!abilityIds.has(abilityId)) {
        log.error("MISSING_REFERENCE", `${w.name}: ability "${abilityId}" not in catalog`);
      }
    }
  }
  for (const m of catalog.mods) {
    if (m.compatibility.kind === "warframe-specific") {
      for (const id of m.compatibility.warframeIds) {
        if (!warframeIds.has(id)) {
          log.error("MISSING_REFERENCE", `Mod ${m.name}: Warframe "${id}" not in catalog`);
        }
      }
    }
  }

  for (const s of catalog.shards) {
    if (new Set(s.effects.map((e) => e.id)).size !== s.effects.length) {
      log.error("DUPLICATE_ID", `${s.name}: duplicate effect id`);
    }
  }

  const known = new Set<string>(KNOWN_POLARITIES);
  const seenPolarities = new Map<string, number>();
  const note = (p: string) => seenPolarities.set(p, (seenPolarities.get(p) ?? 0) + 1);
  for (const w of catalog.warframes) {
    [...w.polarities.aura, ...w.polarities.normal].forEach(note);
    if (w.polarities.exilus) note(w.polarities.exilus);
  }
  catalog.mods.forEach((m) => note(m.polarity));
  for (const [p, count] of seenPolarities) {
    if (!known.has(p))
      log.warn("UNKNOWN_POLARITY", `Polarity "${p}" used ${count}× is not recognised`);
  }
  for (const p of ["aura", "universal"]) {
    if (seenPolarities.has(p)) {
      log.info(
        "UNVERIFIED_POLARITY",
        `Source polarity "${p}" used ${seenPolarities.get(p)}×; its in-game meaning must be verified before capacity rules use it`,
      );
    }
  }
}
