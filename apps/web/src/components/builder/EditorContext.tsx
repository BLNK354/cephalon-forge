"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Arcane, BuildGoal, Mod, Shard, Warframe } from "@cephalon-forge/shared";
import {
  calculateBuild,
  explainItem,
  makeBuilds,
  remixBuild,
  suggestMods,
  type BuildCalculationResult,
  type EngineCatalog,
  type ItemExplanation,
  type MadeBuild,
  type RemixedBuild,
  type GoalStats,
  type ShardChoice,
  type ModSuggestions,
} from "@cephalon-forge/build-engine";
import {
  createBuildEditorStore,
  type BuildEditorState,
  type BuildEditorStore,
} from "@/stores/buildEditor";

interface EditorContextValue {
  store: BuildEditorStore;
  catalog: EngineCatalog;
  mods: Mod[];
  modById: ReadonlyMap<string, Mod>;
  arcanes: Arcane[];
  arcaneById: ReadonlyMap<string, Arcane>;
  shards: Shard[];
  shardById: ReadonlyMap<string, Shard>;
  gameDataVersion: string;
}

const EditorContext = createContext<EditorContextValue | null>(null);

/** One store per mounted editor, so switching Warframes never leaks state. */
export function EditorProvider(props: {
  warframe: Warframe;
  mods: Mod[];
  arcanes: Arcane[];
  shards: Shard[];
  gameDataVersion: string;
  children: ReactNode;
}) {
  const [store] = useState(() => createBuildEditorStore(props.warframe));
  const value = useMemo<EditorContextValue>(() => {
    const modById = new Map(props.mods.map((m) => [m.id, m]));
    const arcaneById = new Map(props.arcanes.map((a) => [a.id, a]));
    const shardById = new Map(props.shards.map((s) => [s.id, s]));
    return {
      store,
      mods: props.mods,
      modById,
      arcanes: props.arcanes,
      arcaneById,
      shards: props.shards,
      shardById,
      gameDataVersion: props.gameDataVersion,
      catalog: {
        warframes: new Map([[props.warframe.id, props.warframe]]),
        mods: modById,
        arcanes: arcaneById,
        shards: shardById,
      },
    };
  }, [store, props.mods, props.arcanes, props.shards, props.warframe, props.gameDataVersion]);

  return <EditorContext.Provider value={value}>{props.children}</EditorContext.Provider>;
}

function useEditorContext() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEditor must be used inside <EditorProvider>");
  return ctx;
}

export function useEditor<T>(selector: (s: BuildEditorState) => T): T {
  return useStore(useEditorContext().store, selector);
}

/** The store itself, for actions outside React render (e.g. after an async load). */
export function useEditorStore(): BuildEditorStore {
  return useEditorContext().store;
}

export function useGameDataVersion(): string {
  return useEditorContext().gameDataVersion;
}

export function useEditorCatalog() {
  const { mods, modById, arcanes, arcaneById, shards, shardById } = useEditorContext();
  return { mods, modById, arcanes, arcaneById, shards, shardById };
}

/** Engine result for the current configuration, recalculated on every edit. */
export function useCalculation(): BuildCalculationResult {
  const { catalog, gameDataVersion } = useEditorContext();
  const warframe = useEditor((s) => s.warframe);
  const configuration = useEditor((s) => s.configuration);
  return useMemo(
    () => calculateBuild({ warframeId: warframe.id, gameDataVersion, configuration }, catalog),
    [catalog, configuration, gameDataVersion, warframe.id],
  );
}

/** What the item in a slot does for the current build, or null when the slot is empty. */
export function useItemExplanation(slotId: string): ItemExplanation | null {
  const { catalog, gameDataVersion } = useEditorContext();
  const warframe = useEditor((s) => s.warframe);
  const configuration = useEditor((s) => s.configuration);
  return useMemo(
    () => explainItem({ warframeId: warframe.id, gameDataVersion, configuration }, catalog, slotId),
    [catalog, configuration, gameDataVersion, slotId, warframe.id],
  );
}

/** Mods that would raise the current build's score for a goal. */
export function useSuggestions(goal: BuildGoal, exclude: ReadonlySet<string>): ModSuggestions {
  const { catalog, gameDataVersion } = useEditorContext();
  const warframe = useEditor((s) => s.warframe);
  const configuration = useEditor((s) => s.configuration);
  return useMemo(
    () =>
      suggestMods({ warframeId: warframe.id, gameDataVersion, configuration }, catalog, goal, {
        exclude,
        limit: 8,
      }),
    [catalog, configuration, exclude, gameDataVersion, goal, warframe.id],
  );
}

/** Forma the remix's original uses, or null when not remixing. */
export function useRemixOriginalForma(): number | null {
  const { catalog, gameDataVersion } = useEditorContext();
  const warframeId = useEditor((s) => s.warframe.id);
  const original = useEditor((s) => s.remix?.configuration);
  return useMemo(
    () =>
      original
        ? calculateBuild({ warframeId, gameDataVersion, configuration: original }, catalog).forma
            .total
        : null,
    [catalog, gameDataVersion, original, warframeId],
  );
}

/** Remixes the shared build this one started from (never the edited copy). Runs on request. */
export function useRemixer() {
  const { catalog, gameDataVersion, store } = useEditorContext();
  return (
    goal: BuildGoal,
    options: { maxForma: number; exclude: ReadonlySet<string>; include?: readonly string[] },
  ): RemixedBuild[] => {
    const { warframe, remix } = store.getState();
    if (!remix) return [];
    return remixBuild(
      { warframeId: warframe.id, gameDataVersion, configuration: remix.configuration },
      catalog,
      goal,
      options,
    );
  };
}

/** Makes whole builds for a goal from the current one. Slow enough to run only on request. */
export function useBuildMaker() {
  const { catalog, gameDataVersion, store } = useEditorContext();
  return (
    goal: BuildGoal,
    options: {
      maxForma: number;
      keepMods: boolean;
      exclude: ReadonlySet<string>;
      include?: readonly string[];
      shards?: ShardChoice;
      arcanes?: boolean;
      players?: GoalStats;
    },
  ): MadeBuild[] => {
    const { warframe, configuration } = store.getState();
    return makeBuilds(
      { warframeId: warframe.id, gameDataVersion, configuration },
      catalog,
      goal,
      options,
    );
  };
}
