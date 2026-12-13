import { createStore } from "zustand/vanilla";
import type { BuildConfiguration, SavedWarframeBuild, Warframe } from "@cephalon-forge/shared";
import {
  createConfiguration,
  setArcane,
  setMod,
  setPolarity,
  setRank,
  setReactor,
  setShard,
} from "@cephalon-forge/build-engine";

/** The saved copy this editor is working on, if any. */
export interface SavedRef {
  buildId: string;
  ownerId: string;
  gameDataVersion: string;
  calculationVersion: string;
}

/**
 * Local editor state for one build. Edits stay in the browser; only an
 * explicit save writes to the backend.
 */
export interface BuildEditorState {
  warframe: Warframe;
  configuration: BuildConfiguration;
  name: string;
  saved: SavedRef | null;
  selectedSlotId: string;
  dirty: boolean;

  selectSlot: (slotId: string) => void;
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  equipArcane: (slotId: string, arcaneId: string | null, rank?: number) => void;
  socketShard: (slotId: string, shard: { shardId: string; effectId: string } | null) => void;
  toggleReactor: (installed: boolean) => void;
  rename: (name: string) => void;
  reset: () => void;
  /** Back to a new, unsaved build, as if the page had just been opened. */
  startNew: () => void;
  /** Replaces the editor contents with a saved build. */
  load: (build: SavedWarframeBuild) => void;
  /** Records a successful save. */
  markSaved: (saved: SavedRef) => void;
}

export type BuildEditorStore = ReturnType<typeof createBuildEditorStore>;

export function createBuildEditorStore(warframe: Warframe) {
  return createStore<BuildEditorState>()((set) => {
    const edit = (change: (c: BuildConfiguration) => BuildConfiguration) =>
      set((s) => ({ configuration: change(s.configuration), dirty: true }));

    const fresh = () => ({
      configuration: createConfiguration(warframe),
      name: `${warframe.name} build`,
      saved: null,
      selectedSlotId: "aura-1",
      dirty: false,
    });

    return {
      warframe,
      ...fresh(),

      selectSlot: (slotId) => set({ selectedSlotId: slotId }),
      equip: (slotId, modId, rank) => edit((c) => setMod(c, slotId, modId, rank)),
      remove: (slotId) => edit((c) => setMod(c, slotId, null)),
      changeRank: (slotId, rank) => edit((c) => setRank(c, slotId, rank)),
      changePolarity: (slotId, polarity) => edit((c) => setPolarity(c, slotId, polarity)),
      equipArcane: (slotId, arcaneId, rank) => edit((c) => setArcane(c, slotId, arcaneId, rank)),
      socketShard: (slotId, shard) => edit((c) => setShard(c, slotId, shard)),
      toggleReactor: (installed) => edit((c) => setReactor(c, installed)),
      rename: (name) => set({ name, dirty: true }),
      reset: () => set({ configuration: createConfiguration(warframe), dirty: true }),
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
          dirty: false,
        }),
      markSaved: (saved) => set({ saved, dirty: false }),
    };
  });
}
