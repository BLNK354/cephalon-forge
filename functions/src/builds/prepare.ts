import {
  calculateBuild,
  CALCULATION_VERSION,
  type EngineCatalog,
} from "@cephalon-forge/build-engine";
import { manifest, mods, warframes } from "@cephalon-forge/game-data";
import {
  SCHEMA_VERSION,
  type SaveBuildRequest,
  type SavedWarframeBuild,
} from "@cephalon-forge/shared";

/** The server's own catalog: the engine re-validates every save with it. */
const catalog: EngineCatalog = {
  warframes: new Map(warframes.map((w) => [w.id, w])),
  mods: new Map(mods.map((m) => [m.id, m])),
};

/**
 * Data integrity problems that block saving outright. Gameplay problems
 * (over capacity, a mod in the wrong slot, duplicates) don't: a player may save
 * a work-in-progress, and the stored validation summary records it.
 */
const BLOCKING = new Set([
  "UNKNOWN_WARFRAME",
  "UNKNOWN_MOD",
  "INVALID_SLOT",
  "DUPLICATE_SLOT",
  "INVALID_RANK",
  "INVALID_POLARITY",
]);

export class BuildRejected extends Error {
  constructor(
    readonly reason: "outdated-data" | "invalid-build",
    message: string,
  ) {
    super(message);
  }
}

export type BuildFields = Omit<SavedWarframeBuild, "id" | "ownerId" | "createdAt">;

/**
 * Turns a client request into the stored fields. Pure: no Firestore, no auth,
 * so it can be unit-tested. The caller adds id, owner and timestamps.
 */
export function prepareBuild(request: SaveBuildRequest, now: number): BuildFields {
  if (request.gameDataVersion !== manifest.version) {
    throw new BuildRejected(
      "outdated-data",
      `This build uses data release ${request.gameDataVersion}; the current release is ${manifest.version}. Reload the builder to update it.`,
    );
  }

  const result = calculateBuild(
    {
      warframeId: request.warframeId,
      gameDataVersion: request.gameDataVersion,
      configuration: request.configuration,
    },
    catalog,
  );
  const blocking = result.errors.filter((e) => BLOCKING.has(e.code));
  if (blocking.length > 0) {
    throw new BuildRejected("invalid-build", blocking.map((e) => e.message).join(" "));
  }

  return {
    name: request.name.trim(),
    warframeId: request.warframeId,
    gameDataVersion: manifest.version,
    schemaVersion: SCHEMA_VERSION,
    calculationVersion: CALCULATION_VERSION,
    configuration: request.configuration,
    validation: {
      valid: result.valid,
      errorCount: result.errors.length,
      warningCount: result.warnings.length,
    },
    visibility: "private",
    updatedAt: now,
  };
}
