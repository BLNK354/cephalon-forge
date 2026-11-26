import { z } from "zod";
import { checkCatalog, type Catalog } from "./checks";
import type { IssueLog } from "./issues";
import { normalizeMods } from "./normalize/mods";
import { normalizeWarframes } from "./normalize/warframes";
import { RawModSchema, RawWarframeSchema } from "./raw-schemas";

/** Raw source JSON → normalized, checked catalog. Pure: no file access. */
export function buildCatalog(
  raw: { warframes: unknown; mods: unknown },
  dataset: string,
  log: IssueLog,
): { catalog: Catalog; excluded: { name: string; reason: string }[] } {
  const rawWarframes = z.array(RawWarframeSchema).parse(raw.warframes);
  const rawMods = z.array(RawModSchema).parse(raw.mods);

  const { warframes, abilities, excluded } = normalizeWarframes(rawWarframes, dataset, log);
  const mods = normalizeMods(rawMods, warframes, dataset, log);

  const catalog: Catalog = {
    warframes: [...warframes].sort((a, b) => a.name.localeCompare(b.name)),
    abilities: [...abilities].sort((a, b) => a.id.localeCompare(b.id)),
    mods: [...mods].sort((a, b) => a.id.localeCompare(b.id)),
  };
  checkCatalog(catalog, log);
  return { catalog, excluded };
}
