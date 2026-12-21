import { buildItemId, buildKind, type SavedBuild } from "@cephalon-forge/shared";
import { builderPath } from "@/features/community/items";

/** Where a saved build opens in the builder. */
export function builderHref(build: SavedBuild): string {
  return `${builderPath(buildKind(build), buildItemId(build))}?build=${build.id}`;
}
