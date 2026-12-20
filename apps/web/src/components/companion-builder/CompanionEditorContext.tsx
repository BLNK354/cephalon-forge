"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Companion, CompanionMod, CompanionPart } from "@cephalon-forge/shared";
import {
  calculateCompanionBuild,
  makeCompanionBuilds,
  scoreCompanionGoals,
  type CompanionBuildGoal,
  type CompanionCalculationResult,
  type CompanionCatalog,
  type CompanionGoalScores,
  type MadeCompanionBuild,
  type MakeCompanionBuildsOptions,
} from "@cephalon-forge/build-engine";
import {
  createCompanionEditorStore,
  type CompanionEditorState,
  type CompanionEditorStore,
} from "@/stores/companionEditor";

interface ContextValue {
  store: CompanionEditorStore;
  catalog: CompanionCatalog;
  mods: CompanionMod[];
  modById: ReadonlyMap<string, CompanionMod>;
  /** A MOA's or Hound's parts; empty for other companions. */
  parts: CompanionPart[];
  gameDataVersion: string;
}

const Context = createContext<ContextValue | null>(null);

/** One store per mounted editor, so switching companions never leaks state. */
export function CompanionEditorProvider(props: {
  companion: Companion;
  mods: CompanionMod[];
  parts: CompanionPart[];
  gameDataVersion: string;
  children: ReactNode;
}) {
  const [store] = useState(() => createCompanionEditorStore(props.companion, props.parts));
  const value = useMemo<ContextValue>(() => {
    const modById = new Map(props.mods.map((m) => [m.id, m]));
    return {
      store,
      mods: props.mods,
      modById,
      parts: props.parts,
      gameDataVersion: props.gameDataVersion,
      catalog: {
        companions: new Map([[props.companion.id, props.companion]]),
        companionMods: modById,
        companionParts: new Map(props.parts.map((p) => [p.id, p])),
      },
    };
  }, [store, props.mods, props.parts, props.companion, props.gameDataVersion]);
  return <Context.Provider value={value}>{props.children}</Context.Provider>;
}

function useCompanionContext() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useCompanionEditor must be used inside <CompanionEditorProvider>");
  return ctx;
}

export function useCompanionEditor<T>(selector: (s: CompanionEditorState) => T): T {
  return useStore(useCompanionContext().store, selector);
}

export function useCompanionEditorStore(): CompanionEditorStore {
  return useCompanionContext().store;
}

export function useCompanionCatalog() {
  const { mods, modById, parts, gameDataVersion } = useCompanionContext();
  return { mods, modById, parts, gameDataVersion };
}

/** Engine result for the current configuration, recalculated on every edit. */
export function useCompanionCalculation(): CompanionCalculationResult {
  const { catalog, gameDataVersion } = useCompanionContext();
  const companionId = useCompanionEditor((s) => s.companion.id);
  const configuration = useCompanionEditor((s) => s.configuration);
  return useMemo(
    () => calculateCompanionBuild({ companionId, gameDataVersion, configuration }, catalog),
    [catalog, configuration, gameDataVersion, companionId],
  );
}

/** Every goal's score for the current build. */
export function useCompanionScores(): CompanionGoalScores {
  const result = useCompanionCalculation();
  const companion = useCompanionEditor((s) => s.companion);
  return useMemo(() => scoreCompanionGoals(result, companion), [result, companion]);
}

/** Makes whole builds from the current one (its parts, Reactor and, if kept, mods). */
export function useCompanionBuildMaker() {
  const { catalog, gameDataVersion, store } = useCompanionContext();
  return (goal: CompanionBuildGoal, options: MakeCompanionBuildsOptions): MadeCompanionBuild[] => {
    const { companion, configuration } = store.getState();
    return makeCompanionBuilds(
      { companionId: companion.id, gameDataVersion, configuration },
      catalog,
      goal,
      options,
    );
  };
}
