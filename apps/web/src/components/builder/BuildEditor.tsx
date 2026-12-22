"use client";

import Link from "next/link";
import { Suspense, useEffect, type ComponentType, type ReactNode } from "react";
import { survivableLevel, type BuildCalculationResult } from "@cephalon-forge/build-engine";
import type { Arcane, Mod, Shard, Warframe } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { Collection } from "./Collection";
import { DragLayer } from "./DragLayer";
import { EditorProvider, useCalculation, useEditor } from "./EditorContext";
import { FormaDock } from "./FormaDock";
import { FrameStage } from "./FrameStage";
import { LevelCounter } from "./LevelCounter";
import { ArrangeButton, PanelArranger, PanelColumn } from "./PanelColumn";
import type { PanelId } from "./panelLayout";
import { SaveControls } from "./SaveControls";
import { RemixLoader } from "./RemixLoader";
import { SavedBuildLoader } from "./SavedBuildLoader";
import { BuildQuestion } from "./BuildQuestion";
import { EditorScorePanel } from "./ScorePanel";
import { SlotGrid } from "./SlotGrid";
import { SlotPanel } from "./SlotPanel";
import { CoveragePanel, StatsPanel } from "./StatsPanel";
import { CapacityPanel, IssuesPanel } from "./StatusPanels";

function EditorHeader() {
  const warframe = useEditor((s) => s.warframe);
  const reactor = useEditor((s) => s.configuration.orokinReactor);
  const toggleReactor = useEditor((s) => s.toggleReactor);
  const reset = useEditor((s) => s.reset);
  const result = useCalculation();

  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/builder" className="hover:text-cyan-300">
              Builder
            </Link>{" "}
            / <span className="text-slate-300">{warframe.name}</span>
          </nav>
          <h1 className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
            {warframe.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LevelCounter survival={survivableLevel(warframe, result)} />
          <label className="reactor relative flex min-h-10 items-center gap-2 pr-3 pl-1 text-sm">
            <input
              type="checkbox"
              checked={reactor}
              onChange={(e) => toggleReactor(e.target.checked)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            <GameArt folder="items" id="orokin-reactor" eager className="h-9 w-9 object-contain" />
            <span>
              Orokin Reactor <span aria-hidden>{reactor ? "· on" : "· off"}</span>
            </span>
          </label>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Remove all mods, arcanes, shards and Forma from this build?"))
                reset();
            }}
            className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            Clear build
          </button>
          <ArrangeButton />
        </div>
        <div className="w-full sm:ml-auto sm:w-auto">
          <Suspense fallback={null}>
            <SaveControls />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        <SavedBuildLoader />
        <RemixLoader />
      </Suspense>
    </header>
  );
}

/** Shows a result panel for the build being edited. Shared builds use the same panels. */
function Calculated(props: { panel: ComponentType<{ result: BuildCalculationResult }> }) {
  return <props.panel result={useCalculation()} />;
}

/** Warns before leaving the page with unsaved edits. */
function UnsavedChangesGuard() {
  const dirty = useEditor((s) => s.dirty);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  return null;
}

/** The panels the player can move between columns. */
const PANELS: Record<PanelId, ReactNode> = {
  capacity: <Calculated panel={CapacityPanel} />,
  forma: <FormaDock />,
  slot: <SlotPanel />,
  stats: <Calculated panel={StatsPanel} />,
  question: <BuildQuestion />,
  score: <Calculated panel={EditorScorePanel} />,
  issues: <Calculated panel={IssuesPanel} />,
  coverage: <Calculated panel={CoveragePanel} />,
};

export function BuildEditor(props: {
  warframe: Warframe;
  mods: Mod[];
  arcanes: Arcane[];
  shards: Shard[];
  gameDataVersion: string;
}) {
  return (
    <EditorProvider
      warframe={props.warframe}
      mods={props.mods}
      arcanes={props.arcanes}
      shards={props.shards}
      gameDataVersion={props.gameDataVersion}
    >
      <UnsavedChangesGuard />
      <DragLayer>
        <div className="arsenal mx-auto max-w-[110rem] px-4 py-5 sm:px-6">
          <EditorHeader />
          <PanelArranger>
            <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem] 2xl:grid-cols-[25rem_minmax(0,1fr)_23rem]">
              {/* On phones the columns dissolve, so the collection can stick to the bottom of
                  the screen all the way from the Warframe down. */}
              <div className="contents lg:block lg:space-y-4">
                <FrameStage />
                <PanelColumn column="left" panels={PANELS} />
              </div>
              <div className="contents min-w-0 lg:block lg:space-y-4">
                <SlotGrid />
                <Collection />
                <PanelColumn column="middle" panels={PANELS} />
              </div>
              <div className="space-y-4 lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 xl:col-span-1 xl:block xl:space-y-4 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto xl:p-1 xl:-m-1 [scrollbar-width:thin]">
                <PanelColumn column="right" panels={PANELS} />
              </div>
            </div>
          </PanelArranger>
        </div>
      </DragLayer>
    </EditorProvider>
  );
}
