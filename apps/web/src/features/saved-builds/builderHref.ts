import { buildItemId, buildKind, type SavedBuild } from "@cephalon-forge/shared";

/** Where a saved build opens in the builder. */
export function builderHref(build: SavedBuild): string {
  const kind = buildKind(build);
  if (kind === "warframe") return `/builder/${buildItemId(build)}?build=${build.id}`;
  if (kind === "companion") return `/builder/companion/${buildItemId(build)}?build=${build.id}`;
  return `/builder/weapon/${buildItemId(build)}?build=${build.id}`;
}
