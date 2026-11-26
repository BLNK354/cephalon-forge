import type { Catalog } from "./checks";
import type { IssueLog } from "./issues";

export interface CatalogDiff {
  previousVersion: string | null;
  sections: Record<string, { added: string[]; removed: string[]; changed: string[] }>;
}

/**
 * Compares a new catalog with the previous release. Also enforces stable ids:
 * the same source uniqueName must keep the same id across releases.
 */
export function diffCatalogs(
  previous: { version: string; catalog: Catalog } | null,
  next: Catalog,
  log: IssueLog,
): CatalogDiff {
  const diff: CatalogDiff = { previousVersion: previous?.version ?? null, sections: {} };

  for (const key of Object.keys(next) as (keyof Catalog)[]) {
    const nextList = next[key] as { id: string; source: { uniqueName: string } }[];
    const prevList = (previous?.catalog[key] ?? []) as typeof nextList;

    const prevById = new Map(prevList.map((r) => [r.id, r]));
    const nextById = new Map(nextList.map((r) => [r.id, r]));
    const prevIdByUnique = new Map(prevList.map((r) => [r.source.uniqueName, r.id]));

    for (const r of nextList) {
      const oldId = prevIdByUnique.get(r.source.uniqueName);
      if (oldId && oldId !== r.id) {
        log.error(
          "ID_CHANGED",
          `${key}: ${r.source.uniqueName} was "${oldId}", now "${r.id}". Saved builds would break; add an alias before publishing.`,
        );
      }
    }

    diff.sections[key] = {
      added: nextList.filter((r) => !prevById.has(r.id)).map((r) => r.id),
      removed: prevList.filter((r) => !nextById.has(r.id)).map((r) => r.id),
      changed: nextList
        .filter((r) => prevById.has(r.id))
        .filter((r) => JSON.stringify(r) !== JSON.stringify(prevById.get(r.id)))
        .map((r) => r.id),
    };

    if (diff.sections[key].removed.length) {
      log.warn(
        "RECORDS_REMOVED",
        `${key}: ${diff.sections[key].removed.length} record(s) removed since ${previous?.version}`,
      );
    }
  }
  return diff;
}
