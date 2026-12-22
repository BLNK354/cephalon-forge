import {
  summarizeLoadout,
  type LoadoutInput,
  type LoadoutSummary,
  type LoadoutWeaponSlot,
} from "@cephalon-forge/build-engine";
import { manifest } from "@cephalon-forge/game-data";
import {
  isWeaponBuildKind,
  type BuildConfiguration,
  type BuildKind,
  type LoadoutSlot,
} from "@cephalon-forge/shared";
import { loadoutCatalogs } from "./engineCatalog";

/** One piece of a loadout: what it is and its mods. */
export interface LoadoutPieceInput {
  kind: BuildKind;
  itemId: string;
  configuration: BuildConfiguration;
}

const WEAPON_SLOTS: LoadoutWeaponSlot[] = [
  "primary",
  "secondary",
  "melee",
  "heavyWeapon",
  "companionWeapon",
  "archGun",
  "archMelee",
];

/** Server only: how a loadout's pieces work together, with the current game data. */
export function loadoutSummary(
  pieces: Partial<Record<LoadoutSlot, LoadoutPieceInput>>,
): LoadoutSummary {
  const input: LoadoutInput = { gameDataVersion: manifest.version, weapons: [] };
  const { warframe, companion, archwing, necramech } = pieces;
  if (warframe?.kind === "warframe") {
    input.warframe = { warframeId: warframe.itemId, configuration: warframe.configuration };
  }
  if (companion?.kind === "companion") {
    input.companion = { companionId: companion.itemId, configuration: companion.configuration };
  }
  if (archwing?.kind === "archwing") {
    input.archwing = { archwingId: archwing.itemId, configuration: archwing.configuration };
  }
  if (necramech?.kind === "necramech") {
    input.necramech = { necramechId: necramech.itemId, configuration: necramech.configuration };
  }
  for (const slot of WEAPON_SLOTS) {
    const piece = pieces[slot];
    if (piece && isWeaponBuildKind(piece.kind)) {
      input.weapons.push({ slot, weaponId: piece.itemId, configuration: piece.configuration });
    }
  }
  return summarizeLoadout(input, loadoutCatalogs);
}
