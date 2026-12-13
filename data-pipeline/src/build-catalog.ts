import { z } from "zod";
import { checkCatalog, type Catalog } from "./checks";
import type { IssueLog } from "./issues";
import { ARCHON_SHARDS } from "./authored/shards";
import { normalizeArcanes } from "./normalize/arcanes";
import { normalizeMods } from "./normalize/mods";
import { normalizeWarframes } from "./normalize/warframes";
import { RawArcaneSchema, RawModSchema, RawWarframeSchema } from "./raw-schemas";

/** Raw source JSON → normalized, checked catalog. Pure: no file access. */
export function buildCatalog(
  raw: { warframes: unknown; mods: unknown; arcanes: unknown },
  dataset: string,
  log: IssueLog,
): { catalog: Catalog; excluded: { name: string; reason: string }[] } {
  const rawWarframes = z.array(RawWarframeSchema).parse(raw.warframes);
  const rawMods = z.array(RawModSchema).parse(raw.mods);

  const rawArcanes = z.array(RawArcaneSchema).parse(raw.arcanes);

  const { warframes, abilities, excluded } = normalizeWarframes(rawWarframes, dataset, log);
  const mods = normalizeMods(rawMods, warframes, dataset, log);
  const arcanes = normalizeArcanes(rawArcanes, dataset, log);

  const catalog: Catalog = {
    warframes: [...warframes].sort((a, b) => a.name.localeCompare(b.name)),
    abilities: [...abilities].sort((a, b) => a.id.localeCompare(b.id)),
    mods: [...mods].sort((a, b) => a.id.localeCompare(b.id)),
    arcanes: [...arcanes.arcanes].sort((a, b) => a.id.localeCompare(b.id)),
    shards: ARCHON_SHARDS,
  };
  checkCatalog(catalog, log);
  return { catalog, excluded: [...excluded, ...arcanes.excluded] };
}
