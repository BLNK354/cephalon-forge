import { createStore } from "zustand/vanilla";
import type {
  BuildConfiguration,
  BuildGoal,
  SavedWarframeBuild,
  Warframe,
} from "@cephalon-forge/shared";
import {
  createConfiguration,
  moveArcane,
  moveMod,
  moveShard,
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
  /** Shared build this one came from, if any. */
  basedOn?: string;
  /** True when it was remixed from `basedOn`, not copied as it was. */
  remix?: boolean;
}

/** The shared build a remix started from. */
export interface RemixOf {
  buildId: string;
  name: string;
  /** Null if the author has no display name any more. */
  authorName: string | null;
  goal: BuildGoal;
  /** Set only for public builds: saving credits them. Unlisted links aren't spread. */
  basedOn?: string;
  /** The original's mods, arcanes and shards, to compare against. */
  configuration: BuildConfiguration;
}

/** A Forma the player picked up: the next slot they choose receives it. */
export type FormaToken = "forma" | "umbra-forma" | "omni-forma";

/**
 * Local editor state for one build. Edits stay in the browser; only an
 * explicit save writes to the backend.
 */
export interface BuildEditorState {
  warframe: Warframe;
  configuration: BuildConfiguration;
  name: string;
  saved: SavedRef | null;
  /** Set while this build is a remix of a shared one, before and after saving. */
  remix: RemixOf | null;
  selectedSlotId: string;
  dirty: boolean;
  /** Forma in hand, after clicking one instead of dragging it. */
  heldForma: FormaToken | null;
  /** Slot that received a plain Forma and still needs a polarity. */
  formaSlotId: string | null;
  /** Shard placed in a slot that still needs an effect. Not part of the build yet. */
  shardDraft: { slotId: string; shardId: string } | null;

  selectSlot: (slotId: string) => void;
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  equipArcane: (slotId: string, arcaneId: string | null, rank?: number) => void;
  socketShard: (slotId: string, shard: { shardId: string; effectId: string } | null) => void;
  toggleReactor: (installed: boolean) => void;
  rename: (name: string) => void;
  moveMod: (from: string, to: string) => void;
  moveArcane: (from: string, to: string) => void;
  moveShard: (from: string, to: string) => void;
  holdForma: (token: FormaToken | null) => void;
  askPolarity: (slotId: string | null) => void;
  draftShard: (slotId: string, shardId: string) => void;
  /** Replaces the mods and polarities with a made build's. */
  applyConfiguration: (configuration: BuildConfiguration) => void;
  reset: () => void;
  /** Back to a new, unsaved build, as if the page had just been opened. */
  startNew: () => void;
  /** Starts a new, unsaved build from a shared one. */
  startRemix: (original: RemixOf) => void;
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

    const idle = { heldForma: null, formaSlotId: null, shardDraft: null };
    const fresh = () => ({
      configuration: createConfiguration(warframe),
      name: `${warframe.name} build`,
      saved: null,
      remix: null,
      selectedSlotId: "aura-1",
      dirty: false,
      ...idle,
    });

    return {
      warframe,
      ...fresh(),

      selectSlot: (slotId) => set({ selectedSlotId: slotId, formaSlotId: null, shardDraft: null }),
      equip: (slotId, modId, rank) => edit((c) => setMod(c, slotId, modId, rank)),
      remove: (slotId) => edit((c) => setMod(c, slotId, null)),
      changeRank: (slotId, rank) => edit((c) => setRank(c, slotId, rank)),
      changePolarity: (slotId, polarity) => {
        edit((c) => setPolarity(c, slotId, polarity));
        set({ heldForma: null, formaSlotId: null });
      },
      equipArcane: (slotId, arcaneId, rank) => edit((c) => setArcane(c, slotId, arcaneId, rank)),
      socketShard: (slotId, shard) => {
        edit((c) => setShard(c, slotId, shard));
        set({ shardDraft: null });
      },
      moveMod: (from, to) => edit((c) => moveMod(c, from, to)),
      moveArcane: (from, to) => edit((c) => moveArcane(c, from, to)),
      moveShard: (from, to) => edit((c) => moveShard(c, from, to)),
      holdForma: (token) => set({ heldForma: token, formaSlotId: null }),
      askPolarity: (slotId) =>
        set(
          slotId
            ? { formaSlotId: slotId, selectedSlotId: slotId, heldForma: null, shardDraft: null }
            : { formaSlotId: null },
        ),
      draftShard: (slotId, shardId) =>
        set({ selectedSlotId: slotId, shardDraft: { slotId, shardId }, formaSlotId: null }),
      toggleReactor: (installed) => edit((c) => setReactor(c, installed)),
      rename: (name) => set({ name, dirty: true }),
      applyConfiguration: (configuration) => set({ configuration, dirty: true, ...idle }),
      reset: () => set({ configuration: createConfiguration(warframe), dirty: true, ...idle }),
      startNew: () => set(fresh()),
      startRemix: (original) =>
        set({
          ...fresh(),
          configuration: original.configuration,
          name: `${original.name} (remix)`.slice(0, 80),
          remix: original,
          dirty: true,
        }),
      load: (build) =>
        set({
          remix: null,
          configuration: build.configuration,
          name: build.name,
          saved: {
            buildId: build.id,
            ownerId: build.ownerId,
            gameDataVersion: build.gameDataVersion,
            calculationVersion: build.calculationVersion,
            basedOn: build.basedOn,
            remix: build.remix,
          },
          dirty: false,
          ...idle,
        }),
      markSaved: (saved) => set({ saved, dirty: false }),
    };
  });
}
