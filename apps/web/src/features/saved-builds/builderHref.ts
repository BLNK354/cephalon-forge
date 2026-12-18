import { buildItemId, buildKind, type SavedBuild } from "@cephalon-forge/shared";

/** Where a saved build opens in the builder. */
export function builderHref(build: SavedBuild): string {
  return buildKind(build) === "warframe"
    ? `/builder/${buildItemId(build)}?build=${build.id}`
    : `/builder/weapon/${buildItemId(build)}?build=${build.id}`;
}
