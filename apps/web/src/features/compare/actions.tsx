"use server";

import type { ReactNode } from "react";
import { calculateBuild, calculateWeaponBuild } from "@cephalon-forge/build-engine";
import { getWarframe, getWeapon, manifest } from "@cephalon-forge/game-data";
import {
  BuildConfigurationSchema,
  type BuildConfiguration,
  type BuildKind,
} from "@cephalon-forge/shared";
import { engineCatalog, weaponEngineCatalog } from "@/lib/engineCatalog";
import { Comparison } from "./Comparison";
import { WeaponComparison } from "./WeaponComparison";

export interface CompareInput {
  kind: BuildKind;
  /** The Warframe or weapon. */
  itemId: string;
  configuration: BuildConfiguration;
}

/**
 * Calculates two builds and returns the finished comparison. It runs on the server because
 * the game data is too big to send, but the browser passes the builds in: only the browser
 * can read the player's private ones. Nothing is stored. Anyone can call this with anything,
 * hence the checks.
 */
export async function renderComparison(a: CompareInput, b: CompareInput): Promise<ReactNode> {
  if (a?.kind !== b?.kind) return null;
  if (a.kind !== "warframe") return compareWeapons(a, b);
  const sides = [a, b].map((input) => {
    const warframe = getWarframe(String(input?.itemId));
    const configuration = BuildConfigurationSchema.safeParse(input?.configuration);
    if (!warframe || !configuration.success) return null;
    return {
      warframe,
      reactor: configuration.data.orokinReactor,
      result: calculateBuild(
        {
          warframeId: warframe.id,
          gameDataVersion: manifest.version,
          configuration: configuration.data,
        },
        engineCatalog,
      ),
    };
  });
  const [x, y] = sides;
  if (!x || !y) return null;
  return <Comparison a={x} b={y} />;
}

function compareWeapons(a: CompareInput, b: CompareInput): ReactNode {
  const sides = [a, b].map((input) => {
    const weapon = getWeapon(String(input?.itemId));
    const configuration = BuildConfigurationSchema.safeParse(input?.configuration);
    if (!weapon || weapon.slot !== input.kind || !configuration.success) return null;
    const engineInput = {
      weaponId: weapon.id,
      gameDataVersion: manifest.version,
      configuration: configuration.data,
    };
    return {
      weapon,
      input: engineInput,
      result: calculateWeaponBuild(engineInput, weaponEngineCatalog),
    };
  });
  const [x, y] = sides;
  if (!x || !y) return null;
  return <WeaponComparison a={x} b={y} />;
}
