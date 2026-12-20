import { createStore } from "zustand/vanilla";
import type {
  BuildConfiguration,
  Companion,
  CompanionPart,
  CompanionPartKind,
  SavedCompanionBuild,
} from "@cephalon-forge/shared";
import {
  createCompanionConfiguration,
  setMod,
  setPolarity,
  setRank,
  setReactor,
} from "@cephalon-forge/build-engine";

/** The saved copy this editor is working on, if any. */
export interface SavedCompanionRef {
  buildId: string;
  ownerId: string;
  gameDataVersion: string;
  calculationVersion: string;
}

/**
 * Local editor state for one companion build. Edits stay in the browser; only an explicit
 * save writes to the backend. Its weapon is built on its own page.
 */
export interface CompanionEditorState {
  companion: Companion;
  configuration: BuildConfiguration;
  name: string;
  saved: SavedCompanionRef | null;
  selectedSlotId: string;
  dirty: boolean;

  selectSlot: (slotId: string) => void;
  /** Puts a mod in a slot, then selects the next empty slot. */
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  toggleReactor: (installed: boolean) => void;
  /** MOAs and Hounds: swaps one part. */
  choosePart: (kind: CompanionPartKind, partId: string) => void;
  /** MOAs and Hounds: gilded or not. */
  toggleGilded: (gilded: boolean) => void;
  /** Replaces the whole configuration, as a made build does. */
  applyConfiguration: (configuration: BuildConfiguration) => void;
  rename: (name: string) => void;
  reset: () => void;
  startNew: () => void;
  load: (build: SavedCompanionBuild) => void;
  markSaved: (saved: SavedCompanionRef) => void;
}

export type CompanionEditorStore = ReturnType<typeof createCompanionEditorStore>;

/** `parts`: the MOA or Hound parts to start with (the first of each kind). */
export function createCompanionEditorStore(
  companion: Companion,
  parts: readonly CompanionPart[] = [],
) {
  return createStore<CompanionEditorState>()((set) => {
    const edit = (change: (c: BuildConfiguration) => BuildConfiguration) =>
      set((s) => ({ configuration: change(s.configuration), dirty: true }));
    const editModular = (
      change: (m: NonNullable<BuildConfiguration["modular"]>) => BuildConfiguration["modular"],
    ) => edit((c) => (c.modular ? { ...c, modular: change(c.modular) } : c));
    const fresh = () => ({
      configuration: createCompanionConfiguration(companion, parts),
      name: `${companion.name} build`,
      saved: null,
      selectedSlotId: "mod-1",
      dirty: false,
    });
    return {
      companion,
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
      choosePart: (kind, partId) => editModular((m) => ({ ...m, [kind]: partId })),
      toggleGilded: (gilded) => editModular((m) => ({ ...m, gilded })),
      applyConfiguration: (configuration) => set({ configuration, dirty: true }),
      rename: (name) => set({ name, dirty: true }),
      // Clears mods and Forma; a MOA or Hound keeps its parts.
      reset: () =>
        set((s) => ({
          configuration: {
            ...createCompanionConfiguration(companion, parts),
            ...(s.configuration.modular ? { modular: s.configuration.modular } : {}),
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
