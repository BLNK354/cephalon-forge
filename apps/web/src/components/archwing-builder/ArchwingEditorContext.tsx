"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Archwing, ArchwingMod } from "@cephalon-forge/shared";
import {
  calculateArchwingBuild,
  makeArchwingBuilds,
  scoreArchwingGoals,
  type ArchwingBuildGoal,
  type ArchwingCalculationResult,
  type ArchwingCatalog,
  type ArchwingGoalScores,
  type MadeArchwingBuild,
  type MakeArchwingBuildsOptions,
} from "@cephalon-forge/build-engine";
import {
  createArchwingEditorStore,
  type ArchwingEditorState,
  type ArchwingEditorStore,
} from "@/stores/archwingEditor";

interface ContextValue {
  store: ArchwingEditorStore;
  catalog: ArchwingCatalog;
  mods: ArchwingMod[];
  modById: ReadonlyMap<string, ArchwingMod>;
  gameDataVersion: string;
}

const Context = createContext<ContextValue | null>(null);

/** One store per mounted editor, so switching Archwings never leaks state. */
export function ArchwingEditorProvider(props: {
  archwing: Archwing;
  mods: ArchwingMod[];
  gameDataVersion: string;
  children: ReactNode;
}) {
  const [store] = useState(() => createArchwingEditorStore(props.archwing));
  const value = useMemo<ContextValue>(() => {
    const modById = new Map(props.mods.map((m) => [m.id, m]));
    return {
      store,
      mods: props.mods,
      modById,
      gameDataVersion: props.gameDataVersion,
      catalog: {
        archwings: new Map([[props.archwing.id, props.archwing]]),
        archwingMods: modById,
      },
    };
  }, [store, props.mods, props.archwing, props.gameDataVersion]);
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

export function useArchwingCatalog() {
  const { mods, modById, gameDataVersion } = useArchwingContext();
  return { mods, modById, gameDataVersion };
}

/** Engine result for the current configuration, recalculated on every edit. */
export function useArchwingCalculation(): ArchwingCalculationResult {
  const { catalog, gameDataVersion } = useArchwingContext();
  const archwingId = useArchwingEditor((s) => s.archwing.id);
  const configuration = useArchwingEditor((s) => s.configuration);
  return useMemo(
    () => calculateArchwingBuild({ archwingId, gameDataVersion, configuration }, catalog),
    [catalog, configuration, gameDataVersion, archwingId],
  );
}

/** Every goal's score for the current build. */
export function useArchwingScores(): ArchwingGoalScores {
  const result = useArchwingCalculation();
  const archwing = useArchwingEditor((s) => s.archwing);
  return useMemo(() => scoreArchwingGoals(result, archwing), [result, archwing]);
}

/** Makes whole builds from the current one (its Reactor and, if kept, mods). */
export function useArchwingBuildMaker() {
  const { catalog, gameDataVersion, store } = useArchwingContext();
  return (goal: ArchwingBuildGoal, options: MakeArchwingBuildsOptions): MadeArchwingBuild[] => {
    const { archwing, configuration } = store.getState();
    return makeArchwingBuilds(
      { archwingId: archwing.id, gameDataVersion, configuration },
      catalog,
      goal,
      options,
    );
  };
}
