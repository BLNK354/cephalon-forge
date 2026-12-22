import {
  ARCHWING_GOALS,
  COMPANION_GOALS,
  makeLoadout,
  NECRAMECH_GOALS,
  type MadeLoadoutPiece,
} from "@cephalon-forge/build-engine";
import { manifest } from "@cephalon-forge/game-data";
import { GOAL_LABELS, type LoadoutSlot, type MakeLoadoutRequest } from "@cephalon-forge/shared";
import {
  archwingEngineCatalog,
  companionEngineCatalog,
  engineCatalog,
  loadoutCatalogs,
  necramechEngineCatalog,
  weaponEngineCatalog,
} from "./engineCatalog";

/** A made piece, with its mods' names for the player to check before saving. */
export interface MadeLoadoutPieceReply extends MadeLoadoutPiece {
  gameDataVersion: string;
  goalLabel: string;
  modNames: string[];
}

export interface MakeLoadoutReply {
  pieces: MadeLoadoutPieceReply[];
  skipped: { slot: LoadoutSlot; itemId: string; reason: string }[];
}

/** Server only: makes one build per item for the goal, with the current game data. */
export function makeLoadoutReply(request: MakeLoadoutRequest): MakeLoadoutReply {
  const made = makeLoadout(
    request.items,
    loadoutCatalogs,
    request.goal,
    manifest.version,
    { maxForma: request.maxForma },
  );
  const modName = (piece: MadeLoadoutPiece, id: string) =>
    (piece.kind === "warframe"
      ? engineCatalog.mods.get(id)?.name
      : piece.kind === "companion"
        ? companionEngineCatalog.companionMods.get(id)?.name
        : piece.kind === "archwing"
          ? archwingEngineCatalog.archwingMods.get(id)?.name
          : piece.kind === "necramech"
            ? necramechEngineCatalog.necramechMods.get(id)?.name
            : weaponEngineCatalog.weaponMods.get(id)?.name) ?? id;
  return {
    skipped: made.skipped,
    pieces: made.pieces.map((p) => ({
      ...p,
      gameDataVersion: manifest.version,
      goalLabel:
        (p.kind === "companion"
          ? COMPANION_GOALS[p.goal as keyof typeof COMPANION_GOALS]
          : p.kind === "archwing"
            ? ARCHWING_GOALS[p.goal as keyof typeof ARCHWING_GOALS]
            : p.kind === "necramech"
              ? NECRAMECH_GOALS[p.goal as keyof typeof NECRAMECH_GOALS]
              : GOAL_LABELS[p.goal as keyof typeof GOAL_LABELS]) ?? p.goal,
      modNames: p.configuration.slots.flatMap((s) => (s.modId ? [modName(p, s.modId)] : [])),
    })),
  };
}
