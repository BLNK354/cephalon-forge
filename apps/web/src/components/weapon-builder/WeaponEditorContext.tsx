"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Weapon, WeaponArcane, WeaponMod, WeaponPart } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  makeWeaponBuilds,
  scoreWeaponGoals,
  type MadeWeaponBuild,
  type MakeWeaponBuildsOptions,
  type WeaponCalculationResult,
  type WeaponCatalog,
  type WeaponGoalScores,
} from "@cephalon-forge/build-engine";
import type { WeaponBuildGoal } from "@cephalon-forge/shared";
import {
  createWeaponEditorStore,
  type WeaponEditorState,
  type WeaponEditorStore,
} from "@/stores/weaponEditor";

interface WeaponEditorContextValue {
  store: WeaponEditorStore;
  catalog: WeaponCatalog;
  mods: WeaponMod[];
  modById: ReadonlyMap<string, WeaponMod>;
  arcanes: WeaponArcane[];
  arcaneById: ReadonlyMap<string, WeaponArcane>;
  /** A Kitgun's or Zaw's parts; empty for other weapons. */
  parts: WeaponPart[];
  gameDataVersion: string;
}

const Context = createContext<WeaponEditorContextValue | null>(null);

/** One store per mounted editor, so switching weapons never leaks state. */
export function WeaponEditorProvider(props: {
  weapon: Weapon;
  mods: WeaponMod[];
  arcanes: WeaponArcane[];
  parts: WeaponPart[];
  gameDataVersion: string;
  children: ReactNode;
}) {
  const [store] = useState(() => createWeaponEditorStore(props.weapon));
  const value = useMemo<WeaponEditorContextValue>(() => {
    const modById = new Map(props.mods.map((m) => [m.id, m]));
    const arcaneById = new Map(props.arcanes.map((a) => [a.id, a]));
    return {
      store,
      mods: props.mods,
      modById,
      arcanes: props.arcanes,
      arcaneById,
      parts: props.parts,
      gameDataVersion: props.gameDataVersion,
      catalog: {
        weapons: new Map([[props.weapon.id, props.weapon]]),
        weaponMods: modById,
        weaponArcanes: arcaneById,
        weaponParts: new Map(props.parts.map((p) => [p.id, p])),
      },
    };
  }, [store, props.mods, props.arcanes, props.parts, props.weapon, props.gameDataVersion]);
  return <Context.Provider value={value}>{props.children}</Context.Provider>;
}

function useWeaponContext() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useWeaponEditor must be used inside <WeaponEditorProvider>");
  return ctx;
}

export function useWeaponEditor<T>(selector: (s: WeaponEditorState) => T): T {
  return useStore(useWeaponContext().store, selector);
}

export function useWeaponEditorStore(): WeaponEditorStore {
  return useWeaponContext().store;
}

export function useWeaponCatalog() {
  const { mods, modById, arcanes, arcaneById, parts, gameDataVersion } = useWeaponContext();
  return { mods, modById, arcanes, arcaneById, parts, gameDataVersion };
}

/** Engine result for the current configuration, recalculated on every edit. */
export function useWeaponCalculation(): WeaponCalculationResult {
  const { catalog, gameDataVersion } = useWeaponContext();
  const weaponId = useWeaponEditor((s) => s.weapon.id);
  const configuration = useWeaponEditor((s) => s.configuration);
  const comboMultiplier = useWeaponEditor((s) => s.comboMultiplier);
  const heavyWeapon = useWeaponEditor((s) => s.heavyWeapon);
  return useMemo(
    () =>
      calculateWeaponBuild(
        { weaponId, gameDataVersion, configuration, comboMultiplier, heavyWeapon },
        catalog,
      ),
    [catalog, configuration, gameDataVersion, weaponId, comboMultiplier, heavyWeapon],
  );
}

/** The build's score for every weapon goal. Melee scores use a fixed combo, not the slider. */
export function useWeaponScores(): WeaponGoalScores | null {
  const { catalog, gameDataVersion } = useWeaponContext();
  const weaponId = useWeaponEditor((s) => s.weapon.id);
  const configuration = useWeaponEditor((s) => s.configuration);
  const heavyWeapon = useWeaponEditor((s) => s.heavyWeapon);
  return useMemo(
    () => scoreWeaponGoals({ weaponId, gameDataVersion, configuration, heavyWeapon }, catalog),
    [catalog, configuration, gameDataVersion, weaponId, heavyWeapon],
  );
}

/** Makes whole builds for a goal from the current one. Runs only on request. */
export function useWeaponBuildMaker() {
  const { catalog, gameDataVersion, store } = useWeaponContext();
  return (goal: WeaponBuildGoal, options: MakeWeaponBuildsOptions): MadeWeaponBuild[] => {
    const { weapon, configuration, heavyWeapon } = store.getState();
    return makeWeaponBuilds(
      { weaponId: weapon.id, gameDataVersion, configuration, heavyWeapon },
      catalog,
      goal,
      options,
    );
  };
}
