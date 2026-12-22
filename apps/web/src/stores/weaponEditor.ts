import { createStore } from "zustand/vanilla";
import {
  RIVEN_MOD_ID,
  type BuildConfiguration,
  type Riven,
  type SavedWeaponBuild,
  type Weapon,
  type WeaponPartKind,
} from "@cephalon-forge/shared";
import {
  createWeaponConfiguration,
  hasStanceSlot,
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
  /** Shared build this one came from, if any. */
  basedOn?: string;
  /** True when it was remixed from `basedOn`, not copied as it was. */
  remix?: boolean;
}

/** The shared weapon build a remix started from. */
export interface WeaponRemixOf {
  buildId: string;
  name: string;
  /** Null if the author has no display name any more. */
  authorName: string | null;
  /** Set only for public builds: saving credits them. Unlisted links aren't spread. */
  basedOn?: string;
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
  /** Set while this build is a remix of a shared one, before and after saving. */
  remix: WeaponRemixOf | null;
  selectedSlotId: string;
  dirty: boolean;
  /** Melee combo multiplier for the numbers (1 to 12). A view setting: not saved. */
  comboMultiplier: number;
  /** An arch-gun's numbers as a heavy weapon in normal missions. A view setting: not saved. */
  heavyWeapon: boolean;

  selectSlot: (slotId: string) => void;
  equip: (slotId: string, modId: string, rank: number) => void;
  remove: (slotId: string) => void;
  changeRank: (slotId: string, rank: number) => void;
  changePolarity: (slotId: string, polarity: string | null) => void;
  equipArcane: (slotId: string, arcaneId: string | null, rank?: number) => void;
  moveMod: (from: string, to: string) => void;
  moveArcane: (from: string, to: string) => void;
  toggleCatalyst: (installed: boolean) => void;
  /** A Kitgun's or Zaw's grip, loader or link. */
  choosePart: (kind: WeaponPartKind, partId: string) => void;
  /** Whether the Kitgun or Zaw is gilded. */
  toggleGilded: (gilded: boolean) => void;
  /** The Riven dialog is open. */
  rivenEditorOpen: boolean;
  openRivenEditor: (open: boolean) => void;
  /** Keeps the typed-in Riven; puts it in the selected mod slot if it isn't equipped yet. */
  saveRiven: (riven: Riven) => void;
  /** Moves the Riven to this slot. */
  equipRiven: (slotId: string) => void;
  /** Forgets the Riven and takes it off the weapon. */
  deleteRiven: () => void;
  setComboMultiplier: (combo: number) => void;
  setHeavyWeapon: (heavyWeapon: boolean) => void;
  rename: (name: string) => void;
  /** Replaces the mods, Forma, Catalyst and arcanes with a made build. */
  applyConfiguration: (configuration: BuildConfiguration) => void;
  reset: () => void;
  /** Back to a new, unsaved build, as if the page had just been opened. */
  startNew: () => void;
  /** Opens a shared build as a new, unsaved build of the player's own. */
  startRemix: (original: WeaponRemixOf, configuration: BuildConfiguration) => void;
  load: (build: SavedWeaponBuild) => void;
  markSaved: (saved: SavedWeaponRef) => void;
}

export type WeaponEditorStore = ReturnType<typeof createWeaponEditorStore>;

/** The slot selected when the editor opens: the stance (a beast's posture), else the first mod slot. */
export function firstSlot(weapon: Weapon): string {
  return hasStanceSlot(weapon) ? "stance" : "mod-1";
}

export function createWeaponEditorStore(weapon: Weapon) {
  return createStore<WeaponEditorState>()((set) => {
    const edit = (change: (c: BuildConfiguration) => BuildConfiguration) =>
      set((s) => ({ configuration: change(s.configuration), dirty: true }));
    const fresh = () => ({
      configuration: createWeaponConfiguration(weapon),
      name: `${weapon.name} build`,
      saved: null,
      remix: null,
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
      choosePart: (kind, partId) =>
        edit((c) =>
          c.weaponParts ? { ...c, weaponParts: { ...c.weaponParts, [kind]: partId } } : c,
        ),
      toggleGilded: (gilded) =>
        edit((c) => (c.weaponParts ? { ...c, weaponParts: { ...c.weaponParts, gilded } } : c)),
      comboMultiplier: 1,
      heavyWeapon: false,
      rivenEditorOpen: false,
      openRivenEditor: (open) => set({ rivenEditorOpen: open }),
      saveRiven: (riven) =>
        set((s) => {
          let slots = s.configuration.slots.map((slot) =>
            slot.modId === RIVEN_MOD_ID ? { ...slot, rank: riven.rank } : slot,
          );
          const placed = slots.some((slot) => slot.modId === RIVEN_MOD_ID);
          if (!placed && s.selectedSlotId.startsWith("mod-")) {
            slots = slots.map((slot) =>
              slot.slotId === s.selectedSlotId
                ? { ...slot, modId: RIVEN_MOD_ID, rank: riven.rank }
                : slot,
            );
          }
          return {
            configuration: { ...s.configuration, slots, riven },
            dirty: true,
            rivenEditorOpen: false,
          };
        }),
      equipRiven: (slotId) =>
        edit((c) => ({
          ...c,
          slots: c.slots.map((slot) =>
            slot.slotId === slotId
              ? { ...slot, modId: RIVEN_MOD_ID, rank: c.riven?.rank ?? 0 }
              : slot.modId === RIVEN_MOD_ID
                ? { ...slot, modId: null, rank: 0 }
                : slot,
          ),
        })),
      deleteRiven: () =>
        set((s) => {
          // Firestore refuses undefined values, so the key goes rather than being set to undefined.
          const { riven: _riven, ...rest } = s.configuration;
          void _riven;
          const slots = rest.slots.map((slot) =>
            slot.modId === RIVEN_MOD_ID ? { ...slot, modId: null, rank: 0 } : slot,
          );
          return { configuration: { ...rest, slots }, dirty: true, rivenEditorOpen: false };
        }),
      setComboMultiplier: (combo) =>
        set({ comboMultiplier: Math.min(12, Math.max(1, Math.round(combo) || 1)) }),
      setHeavyWeapon: (heavyWeapon) =>
        set({ heavyWeapon: heavyWeapon && weapon.atmosphere !== null }),
      rename: (name) => set({ name, dirty: true }),
      applyConfiguration: (configuration) => set({ configuration, dirty: true }),
      // Clearing keeps a Kitgun's or Zaw's parts: they're the weapon, not the build.
      reset: () =>
        set((s) => {
          const empty = createWeaponConfiguration(weapon);
          const parts = s.configuration.weaponParts;
          return { configuration: parts ? { ...empty, weaponParts: parts } : empty, dirty: true };
        }),
      startNew: () => set(fresh()),
      startRemix: (original, configuration) =>
        set({
          ...fresh(),
          configuration,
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
          selectedSlotId: firstSlot(weapon),
          dirty: false,
        }),
      markSaved: (saved) => set({ saved, dirty: false }),
    };
  });
}
