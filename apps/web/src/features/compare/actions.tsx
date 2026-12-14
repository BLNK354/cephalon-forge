"use server";

import type { ReactNode } from "react";
import { calculateBuild } from "@cephalon-forge/build-engine";
import { getWarframe, manifest } from "@cephalon-forge/game-data";
import { BuildConfigurationSchema, type BuildConfiguration } from "@cephalon-forge/shared";
import { engineCatalog } from "@/lib/engineCatalog";
import { Comparison } from "./Comparison";

export interface CompareInput {
  warframeId: string;
  configuration: BuildConfiguration;
}

/**
 * Calculates two builds and returns the finished comparison. It runs on the server because
 * the game data is too big to send, but the browser passes the builds in: only the browser
 * can read the player's private ones. Nothing is stored. Anyone can call this with anything,
 * hence the checks.
 */
export async function renderComparison(a: CompareInput, b: CompareInput): Promise<ReactNode> {
  const sides = [a, b].map((input) => {
    const warframe = getWarframe(String(input?.warframeId));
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
