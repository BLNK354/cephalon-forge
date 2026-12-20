import {
  summarizeLoadout,
  type LoadoutInput,
  type LoadoutSummary,
  type LoadoutWeaponSlot,
} from "@cephalon-forge/build-engine";
import { manifest } from "@cephalon-forge/game-data";
import type { BuildConfiguration, BuildKind, LoadoutSlot } from "@cephalon-forge/shared";
import { companionEngineCatalog, engineCatalog, weaponEngineCatalog } from "./engineCatalog";

/** One piece of a loadout: what it is and its mods. */
export interface LoadoutPieceInput {
  kind: BuildKind;
  itemId: string;
  configuration: BuildConfiguration;
}

const WEAPON_SLOTS: LoadoutWeaponSlot[] = ["primary", "secondary", "melee", "companionWeapon"];

/** Server only: how a loadout's pieces work together, with the current game data. */
export function loadoutSummary(
  pieces: Partial<Record<LoadoutSlot, LoadoutPieceInput>>,
): LoadoutSummary {
  const input: LoadoutInput = { gameDataVersion: manifest.version, weapons: [] };
  const { warframe, companion } = pieces;
  if (warframe?.kind === "warframe") {
    input.warframe = { warframeId: warframe.itemId, configuration: warframe.configuration };
  }
  if (companion?.kind === "companion") {
    input.companion = { companionId: companion.itemId, configuration: companion.configuration };
  }
  for (const slot of WEAPON_SLOTS) {
    const piece = pieces[slot];
    if (piece && piece.kind !== "warframe" && piece.kind !== "companion") {
      input.weapons.push({ slot, weaponId: piece.itemId, configuration: piece.configuration });
    }
  }
  return summarizeLoadout(input, {
    engine: engineCatalog,
    weapon: weaponEngineCatalog,
    companion: companionEngineCatalog,
  });
}
