import { createStore } from "zustand/vanilla";
import type {
  BuildConfiguration,
  SavedArchwingBuild,
  SavedKDriveBuild,
  SavedNecramechBuild,
} from "@cephalon-forge/shared";
import {
  createVehicleConfiguration,
  setMod,
  type VehicleItem,
  type VehicleKind,
  setPolarity,
  setRank,
  setReactor,
} from "@cephalon-forge/build-engine";

/** The saved copy this editor is working on, if any. */
export interface SavedArchwingRef {
  buildId: string;
  ownerId: string;
  gameDataVersion: string;
  calculationVersion: string;
}

/**
 * Local editor state for one Archwing, Necramech or K-Drive build (`kind`; Necramechs share
 * the Archwing shapes). Edits stay in the browser; only an explicit save writes to the backend.
 * Its arch weapons are built on the weapon pages.
 */
export interface ArchwingEditorState {
  kind: VehicleKind;
  /** The Archwing, Necramech or K-Drive. */
  archwing: VehicleItem;
  configuration: BuildConfiguration;
  name: string;
  saved: SavedArchwingRef | null;
  selectedSlotId: string;
  dirty: boolean;

  selectSlot: (slotId: string) => void;
  /** Puts a mod in a slot, then selects the next empty slot. */
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  toggleReactor: (installed: boolean) => void;
  /** Replaces the whole configuration, as a made build does. */
  applyConfiguration: (configuration: BuildConfiguration) => void;
  rename: (name: string) => void;
  reset: () => void;
  startNew: () => void;
  load: (build: SavedArchwingBuild | SavedNecramechBuild | SavedKDriveBuild) => void;
  markSaved: (saved: SavedArchwingRef) => void;
}

export type ArchwingEditorStore = ReturnType<typeof createArchwingEditorStore>;

export function createArchwingEditorStore(archwing: VehicleItem, kind: VehicleKind = "archwing") {
  return createStore<ArchwingEditorState>()((set) => {
    const edit = (change: (c: BuildConfiguration) => BuildConfiguration) =>
      set((s) => ({ configuration: change(s.configuration), dirty: true }));
    const fresh = () => ({
      configuration: createVehicleConfiguration(kind, archwing),
      name: `${archwing.name} build`,
      saved: null,
      selectedSlotId: "mod-1",
      dirty: false,
    });
    return {
      kind,
      archwing,
      ...fresh(),
      selectSlot: (slotId) => set({ selectedSlotId: slotId }),
      equip: (slotId, modId, rank) =>
        set((s) => {
          const configuration = setMod(s.configuration, slotId, modId, rank);
          const empty = configuration.slots.find((slot) => !slot.modId);
          return { configuration, dirty: true, selectedSlotId: empty?.slotId ?? slotId };
        }),
      remove: (slotId) => edit((c) => setMod(c, slotId, null)),
      changeRank: (slotId, rank) => edit((c) => setRank(c, slotId, rank)),
      changePolarity: (slotId, polarity) => edit((c) => setPolarity(c, slotId, polarity)),
      toggleReactor: (installed) => edit((c) => setReactor(c, installed)),
      applyConfiguration: (configuration) => set({ configuration, dirty: true }),
      rename: (name) => set({ name, dirty: true }),
      reset: () =>
        set((s) => ({
          configuration: {
            ...createVehicleConfiguration(kind, archwing),
            orokinReactor: s.configuration.orokinReactor,
          },
          dirty: true,
        })),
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
          selectedSlotId: "mod-1",
          dirty: false,
        }),
      markSaved: (saved) => set({ saved, dirty: false }),
    };
  });
}
