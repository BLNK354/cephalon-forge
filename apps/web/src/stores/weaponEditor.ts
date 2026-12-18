import { createStore } from "zustand/vanilla";
import type { BuildConfiguration, SavedWeaponBuild, Weapon } from "@cephalon-forge/shared";
import {
  createWeaponConfiguration,
  moveArcane,
  moveMod,
  setArcane,
  setMod,
  setPolarity,
  setRank,
  setReactor,
} from "@cephalon-forge/build-engine";

/** The saved copy this editor is working on, if any. */
export interface SavedWeaponRef {
  buildId: string;
  ownerId: string;
  gameDataVersion: string;
  calculationVersion: string;
}

/**
 * Local editor state for one weapon build. Edits stay in the browser; only an explicit save
 * writes to the backend. `configuration.orokinReactor` is the weapon's Orokin Catalyst.
 */
export interface WeaponEditorState {
  weapon: Weapon;
  configuration: BuildConfiguration;
  name: string;
  saved: SavedWeaponRef | null;
  selectedSlotId: string;
  dirty: boolean;
  /** Melee combo multiplier for the numbers (1 to 12). A view setting: not saved. */
  comboMultiplier: number;

  selectSlot: (slotId: string) => void;
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  equipArcane: (slotId: string, arcaneId: string | null, rank?: number) => void;
  moveMod: (from: string, to: string) => void;
  moveArcane: (from: string, to: string) => void;
  toggleCatalyst: (installed: boolean) => void;
  setComboMultiplier: (combo: number) => void;
  rename: (name: string) => void;
  reset: () => void;
  /** Back to a new, unsaved build, as if the page had just been opened. */
  startNew: () => void;
  load: (build: SavedWeaponBuild) => void;
  markSaved: (saved: SavedWeaponRef) => void;
}

export type WeaponEditorStore = ReturnType<typeof createWeaponEditorStore>;

/** The slot selected when the editor opens: the stance for melee, else the first mod slot. */
export function firstSlot(weapon: Weapon): string {
  return weapon.slot === "melee" ? "stance" : "mod-1";
}

export function createWeaponEditorStore(weapon: Weapon) {
  return createStore<WeaponEditorState>()((set) => {
    const edit = (change: (c: BuildConfiguration) => BuildConfiguration) =>
      set((s) => ({ configuration: change(s.configuration), dirty: true }));
    const fresh = () => ({
      configuration: createWeaponConfiguration(weapon),
      name: `${weapon.name} build`,
      saved: null,
      selectedSlotId: firstSlot(weapon),
      dirty: false,
    });

    return {
      weapon,
      ...fresh(),
      selectSlot: (slotId) => set({ selectedSlotId: slotId }),
      equip: (slotId, modId, rank) => edit((c) => setMod(c, slotId, modId, rank)),
      remove: (slotId) => edit((c) => setMod(c, slotId, null)),
      changeRank: (slotId, rank) => edit((c) => setRank(c, slotId, rank)),
      changePolarity: (slotId, polarity) => edit((c) => setPolarity(c, slotId, polarity)),
      equipArcane: (slotId, arcaneId, rank) => edit((c) => setArcane(c, slotId, arcaneId, rank)),
      moveMod: (from, to) => edit((c) => moveMod(c, from, to)),
      moveArcane: (from, to) => edit((c) => moveArcane(c, from, to)),
      toggleCatalyst: (installed) => edit((c) => setReactor(c, installed)),
      comboMultiplier: 1,
      setComboMultiplier: (combo) =>
        set({ comboMultiplier: Math.min(12, Math.max(1, Math.round(combo) || 1)) }),
      rename: (name) => set({ name, dirty: true }),
      reset: () => set({ configuration: createWeaponConfiguration(weapon), dirty: true }),
      startNew: () => set(fresh()),
      load: (build) =>
        set({
          configuration: build.configuration,
          name: build.name,
          saved: {
            buildId: build.id,
            ownerId: build.ownerId,
            gameDataVersion: build.gameDataVersion,
            calculationVersion: build.calculationVersion,
          },
          selectedSlotId: firstSlot(weapon),
          dirty: false,
        }),
      markSaved: (saved) => set({ saved, dirty: false }),
    };
  });
}
