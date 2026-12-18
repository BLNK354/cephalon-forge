"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Weapon, WeaponArcane, WeaponMod } from "@cephalon-forge/shared";
import {
  calculateWeaponBuild,
  type WeaponCalculationResult,
  type WeaponCatalog,
} from "@cephalon-forge/build-engine";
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
  gameDataVersion: string;
}

const Context = createContext<WeaponEditorContextValue | null>(null);

/** One store per mounted editor, so switching weapons never leaks state. */
export function WeaponEditorProvider(props: {
  weapon: Weapon;
  mods: WeaponMod[];
  arcanes: WeaponArcane[];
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
      gameDataVersion: props.gameDataVersion,
      catalog: {
        weapons: new Map([[props.weapon.id, props.weapon]]),
        weaponMods: modById,
        weaponArcanes: arcaneById,
      },
    };
  }, [store, props.mods, props.arcanes, props.weapon, props.gameDataVersion]);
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
  const { mods, modById, arcanes, arcaneById, gameDataVersion } = useWeaponContext();
  return { mods, modById, arcanes, arcaneById, gameDataVersion };
}

/** Engine result for the current configuration, recalculated on every edit. */
export function useWeaponCalculation(): WeaponCalculationResult {
  const { catalog, gameDataVersion } = useWeaponContext();
  const weaponId = useWeaponEditor((s) => s.weapon.id);
  const configuration = useWeaponEditor((s) => s.configuration);
  const comboMultiplier = useWeaponEditor((s) => s.comboMultiplier);
  return useMemo(
    () =>
      calculateWeaponBuild({ weaponId, gameDataVersion, configuration, comboMultiplier }, catalog),
    [catalog, configuration, gameDataVersion, weaponId, comboMultiplier],
  );
}
