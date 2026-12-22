"use client";

import Link from "next/link";
import { Suspense, useEffect } from "react";
import type { WeaponCalculationResult } from "@cephalon-forge/build-engine";
import type { Weapon, WeaponArcane, WeaponMod, WeaponPart } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { CapacityPanel, IssuesPanel } from "@/components/builder/StatusPanels";
import { CoveragePanel } from "@/components/builder/StatsPanel";
import { companionWeaponLabel, SLOT_LABEL, TYPE_LABEL } from "@/components/weapons/labels";
import { WeaponBuildLoader } from "./WeaponBuildLoader";
import { WeaponRemixLoader } from "./WeaponRemixLoader";
import { WeaponCollection } from "./WeaponCollection";
import { WeaponDragLayer } from "./WeaponDragLayer";
import { useWeaponCalculation, useWeaponEditor, WeaponEditorProvider } from "./WeaponEditorContext";
import { WeaponPartsPanel } from "./WeaponPartsPanel";
import { WeaponSaveControls } from "./WeaponSaveControls";
import { WeaponSlotGrid } from "./WeaponSlotGrid";
import { WeaponSlotPanel } from "./WeaponSlotPanel";
import { RivenEditor } from "./RivenEditor";
import { WeaponScorePanel } from "./WeaponScorePanel";
import { DamageNumbersPanel, MeleePanel, WeaponStatsPanel } from "./WeaponStatsPanel";

function Header() {
  const weapon = useWeaponEditor((s) => s.weapon);
  const catalyst = useWeaponEditor((s) => s.configuration.orokinReactor);
  const toggleCatalyst = useWeaponEditor((s) => s.toggleCatalyst);
  const reset = useWeaponEditor((s) => s.reset);
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/weapons" className="hover:text-cyan-300">
              Weapons
            </Link>{" "}
            /{" "}
            <Link href={`/weapons/${weapon.id}`} className="text-slate-300 hover:text-cyan-300">
              {weapon.name}
            </Link>
          </nav>
          <h1 className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
            {weapon.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {weapon.companion === "beast" ? (
            <p className="reactor relative flex min-h-10 items-center gap-2 pr-3 pl-1 text-sm">
              <GameArt
                folder="items"
                id="orokin-catalyst"
                eager
                className="h-9 w-9 object-contain"
              />
              <span>Orokin Catalyst · built in</span>
            </p>
          ) : (
            <label className="reactor relative flex min-h-10 items-center gap-2 pr-3 pl-1 text-sm">
              <input
                type="checkbox"
                checked={catalyst}
                onChange={(e) => toggleCatalyst(e.target.checked)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
              <GameArt
                folder="items"
                id="orokin-catalyst"
                eager
                className="h-9 w-9 object-contain"
              />
              <span>
                Orokin Catalyst <span aria-hidden>{catalyst ? "· on" : "· off"}</span>
              </span>
            </label>
          )}
          <HeavyWeaponChoice />
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Remove all mods, arcanes and Forma from this build?")) reset();
            }}
            className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            Clear build
          </button>
        </div>
        <div className="w-full sm:ml-auto sm:w-auto">
          <Suspense fallback={null}>
            <WeaponSaveControls />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        <WeaponBuildLoader />
        <WeaponRemixLoader />
      </Suspense>
    </header>
  );
}

/**
 * An arch-gun is used in space with an Archwing, or as the heavy weapon in normal missions,
 * where it has other stats. Only the numbers change: the mods are the same build.
 */
function HeavyWeaponChoice() {
  const weapon = useWeaponEditor((s) => s.weapon);
  const heavyWeapon = useWeaponEditor((s) => s.heavyWeapon);
  const setHeavyWeapon = useWeaponEditor((s) => s.setHeavyWeapon);
  if (weapon.slot !== "arch-gun" || !weapon.atmosphere) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-slate-300">
      Numbers for
      <select
        aria-label="Numbers for"
        value={heavyWeapon ? "heavy" : "space"}
        onChange={(e) => setHeavyWeapon(e.target.value === "heavy")}
        className="min-h-10 rounded-md border border-slate-700 bg-slate-950 px-2 text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        <option value="space">In space, with an Archwing</option>
        <option value="heavy">As a heavy weapon</option>
      </select>
    </label>
  );
}

/** The weapon's picture, kind and mastery rank. */
function WeaponCard() {
  const weapon = useWeaponEditor((s) => s.weapon);
  return (
    <div className="hud p-4">
      <div className="flex h-36 items-center justify-center">
        <GameArt
          folder="weapons"
          id={weapon.id}
          eager
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <p className="mt-2 text-center text-sm text-slate-400">
        {weapon.companion ? `${companionWeaponLabel(weapon)} · ` : ""}
        {weapon.modular ? `${weapon.modular.kind === "kitgun" ? "Kitgun" : "Zaw"} · ` : ""}
        {SLOT_LABEL[weapon.slot]} ·{" "}
        {weapon.slot === "melee" ? weapon.className : TYPE_LABEL[weapon.type]}
        {weapon.trigger ? ` · ${weapon.trigger}` : ""}
      </p>
    </div>
  );
}

/** Guns and sentinel glaives have no stance slot, so their capacity has no bonus row. */
function shownCapacity({ slots, capacity }: WeaponCalculationResult) {
  const { base, maximum, used, remaining } = capacity;
  return slots.some((s) => s.kind === "stance") ? capacity : { base, maximum, used, remaining };
}

function Panels({ column }: { column: "left" | "right" }) {
  const result = useWeaponCalculation();
  const setComboMultiplier = useWeaponEditor((s) => s.setComboMultiplier);
  return column === "left" ? (
    <>
      <CapacityPanel result={{ capacity: shownCapacity(result) }} />
      <WeaponStatsPanel result={result} />
    </>
  ) : (
    <>
      <WeaponSlotPanel />
      <DamageNumbersPanel result={result} />
      <MeleePanel result={result} onComboChange={setComboMultiplier} />
      <WeaponScorePanel />
      <IssuesPanel result={result} />
      <CoveragePanel result={result} />
    </>
  );
}

/** Warns before leaving the page with unsaved edits. */
function UnsavedChangesGuard() {
  const dirty = useWeaponEditor((s) => s.dirty);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  return null;
}

export function WeaponEditor(props: {
  weapon: Weapon;
  mods: WeaponMod[];
  arcanes: WeaponArcane[];
  parts: WeaponPart[];
  gameDataVersion: string;
}) {
  return (
    <WeaponEditorProvider {...props}>
      <UnsavedChangesGuard />
      <RivenEditor />
      <WeaponDragLayer>
        <div className="arsenal mx-auto max-w-[110rem] px-4 py-5 sm:px-6">
          <Header />
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem] 2xl:grid-cols-[25rem_minmax(0,1fr)_23rem]">
            <div className="space-y-4">
              <WeaponCard />
              <WeaponPartsPanel />
              <Panels column="left" />
            </div>
            <div className="min-w-0 space-y-4">
              <WeaponSlotGrid />
              <WeaponCollection />
            </div>
            <div className="space-y-4 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto xl:p-1 xl:-m-1 [scrollbar-width:thin]">
              <Panels column="right" />
            </div>
          </div>
        </div>
      </WeaponDragLayer>
    </WeaponEditorProvider>
  );
}
