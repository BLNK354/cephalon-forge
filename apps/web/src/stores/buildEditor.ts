import { createStore } from "zustand/vanilla";
import type { BuildConfiguration, Warframe } from "@cephalon-forge/shared";
import {
  createConfiguration,
  setMod,
  setPolarity,
  setRank,
  setReactor,
} from "@cephalon-forge/build-engine";

/**
 * Local editor state for one build. Nothing here is persisted: edits stay in
 * the browser until saving arrives (Milestone E).
 */
export interface BuildEditorState {
  warframe: Warframe;
  configuration: BuildConfiguration;
  selectedSlotId: string;
  dirty: boolean;

  selectSlot: (slotId: string) => void;
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  toggleReactor: (installed: boolean) => void;
  reset: () => void;
}

export type BuildEditorStore = ReturnType<typeof createBuildEditorStore>;

export function createBuildEditorStore(warframe: Warframe) {
  return createStore<BuildEditorState>()((set) => {
    const edit = (change: (c: BuildConfiguration) => BuildConfiguration) =>
      set((s) => ({ configuration: change(s.configuration), dirty: true }));

    return {
      warframe,
      configuration: createConfiguration(warframe),
      selectedSlotId: "aura-1",
      dirty: false,

      selectSlot: (slotId) => set({ selectedSlotId: slotId }),
      equip: (slotId, modId, rank) => edit((c) => setMod(c, slotId, modId, rank)),
      remove: (slotId) => edit((c) => setMod(c, slotId, null)),
      changeRank: (slotId, rank) => edit((c) => setRank(c, slotId, rank)),
      changePolarity: (slotId, polarity) => edit((c) => setPolarity(c, slotId, polarity)),
      toggleReactor: (installed) => edit((c) => setReactor(c, installed)),
      reset: () => set({ configuration: createConfiguration(warframe), dirty: false }),
    };
  });
}
