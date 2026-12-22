"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Archwing, ArchwingMod } from "@cephalon-forge/shared";
import {
  calculateVehicleBuild,
  makeVehicleBuilds,
  scoreVehicleGoals,
  type ArchwingCalculationResult,
  type ArchwingGoalScores,
  type MadeArchwingBuild,
  type MakeArchwingBuildsOptions,
  type VehicleBuildGoal,
  type ScoredVehicleKind,
  type VehicleCatalog,
  type VehicleItem,
  type VehicleKind,
} from "@cephalon-forge/build-engine";
import type { ArtFolder } from "@/lib/gameArt";
import {
  createArchwingEditorStore,
  type ArchwingEditorState,
  type ArchwingEditorStore,
} from "@/stores/archwingEditor";

/** What the builder calls each vehicle, and where its pages and art are. */
export const VEHICLE_UI: Record<
  VehicleKind,
  {
    label: string;
    plural: string;
    folder: ArtFolder;
    modFolder: ArtFolder;
    builderPath: string;
    listHref: string;
  }
> = {
  archwing: {
    label: "Archwing",
    plural: "Archwings",
    folder: "archwings",
    modFolder: "archwing-mods",
    builderPath: "/builder/archwing",
    listHref: "/archwings",
  },
  necramech: {
    label: "Necramech",
    plural: "Necramechs",
    folder: "necramechs",
    modFolder: "necramech-mods",
    builderPath: "/builder/necramech",
    listHref: "/archwings#necramechs",
  },
  "k-drive": {
    label: "K-Drive",
    plural: "K-Drives",
    folder: "kdrives",
    modFolder: "kdrive-mods",
    builderPath: "/builder/k-drive",
    listHref: "/archwings#k-drives",
  },
};

/** Archwings and Necramechs have goal scores and a build maker; K-Drives don't. */
export const isScoredVehicle = (kind: VehicleKind): kind is ScoredVehicleKind => kind !== "k-drive";

interface ContextValue {
  kind: VehicleKind;
  store: ArchwingEditorStore;
  catalog: VehicleCatalog;
  mods: ArchwingMod[];
  modById: ReadonlyMap<string, ArchwingMod>;
  gameDataVersion: string;
}

const Context = createContext<ContextValue | null>(null);

/** One store per mounted editor, so switching vehicles never leaks state. */
export function ArchwingEditorProvider(props: {
  kind: VehicleKind;
  archwing: VehicleItem;
  mods: ArchwingMod[];
  gameDataVersion: string;
  children: ReactNode;
}) {
  const [store] = useState(() => createArchwingEditorStore(props.archwing, props.kind));
  const value = useMemo<ContextValue>(() => {
    const modById = new Map(props.mods.map((m) => [m.id, m]));
    return {
      kind: props.kind,
      store,
      mods: props.mods,
      modById,
      gameDataVersion: props.gameDataVersion,
      catalog: {
        items: new Map([[props.archwing.id, props.archwing]]),
        mods: modById,
      },
    };
  }, [store, props.kind, props.mods, props.archwing, props.gameDataVersion]);
  return <Context.Provider value={value}>{props.children}</Context.Provider>;
}

function useArchwingContext() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useArchwingEditor must be used inside <ArchwingEditorProvider>");
  return ctx;
}

export function useArchwingEditor<T>(selector: (s: ArchwingEditorState) => T): T {
  return useStore(useArchwingContext().store, selector);
}

export function useArchwingEditorStore(): ArchwingEditorStore {
  return useArchwingContext().store;
}

/** Archwing, Necramech or K-Drive, with its labels and paths. */
export function useVehicle() {
  const { kind } = useArchwingContext();
  return { kind, ...VEHICLE_UI[kind] };
}

export function useArchwingCatalog() {
  const { mods, modById, gameDataVersion } = useArchwingContext();
  return { mods, modById, gameDataVersion };
}

/** Engine result for the current configuration, recalculated on every edit. */
export function useArchwingCalculation(): ArchwingCalculationResult {
  const { kind, catalog, gameDataVersion } = useArchwingContext();
  const itemId = useArchwingEditor((s) => s.archwing.id);
  const configuration = useArchwingEditor((s) => s.configuration);
  return useMemo(
    () => calculateVehicleBuild(kind, { itemId, gameDataVersion, configuration }, catalog),
    [kind, catalog, configuration, gameDataVersion, itemId],
  );
}

/** Every goal's score for the current build. Only for Archwings and Necramechs. */
export function useArchwingScores(): ArchwingGoalScores {
  const { kind } = useScoredContext();
  const result = useArchwingCalculation();
  const archwing = useArchwingEditor((s) => s.archwing) as Archwing;
  return useMemo(() => scoreVehicleGoals(kind, result, archwing), [kind, result, archwing]);
}

/** Makes whole builds from the current one (its Reactor and, if kept, mods). */
export function useArchwingBuildMaker() {
  const { kind, catalog, gameDataVersion, store } = useScoredContext();
  return (goal: VehicleBuildGoal, options: MakeArchwingBuildsOptions): MadeArchwingBuild[] => {
    const { archwing, configuration } = store.getState();
    return makeVehicleBuilds(
      kind,
      { itemId: archwing.id, gameDataVersion, configuration },
      catalog as VehicleCatalog<Archwing>,
      goal,
      options,
    );
  };
}

/** The context, for the score panel and maker, which K-Drive builders don't show. */
function useScoredContext() {
  const ctx = useArchwingContext();
  const { kind } = ctx;
  if (!isScoredVehicle(kind)) throw new Error(`${kind} builds have no scores`);
  return { ...ctx, kind };
}
