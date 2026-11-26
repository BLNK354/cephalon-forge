"use client";

import Link from "next/link";
import { useEffect } from "react";
import type { Mod, Warframe } from "@cephalon-forge/shared";
import { EditorProvider, useEditor } from "./EditorContext";
import { SlotGrid } from "./SlotGrid";
import { SlotPanel } from "./SlotPanel";
import { CoveragePanel, StatsPanel } from "./StatsPanel";
import { CapacityPanel, FormaPanel, IssuesPanel } from "./StatusPanels";

function EditorHeader() {
  const warframe = useEditor((s) => s.warframe);
  const reactor = useEditor((s) => s.configuration.orokinReactor);
  const toggleReactor = useEditor((s) => s.toggleReactor);
  const dirty = useEditor((s) => s.dirty);
  const reset = useEditor((s) => s.reset);

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
          <Link href="/builder" className="hover:text-cyan-300">
            Builder
          </Link>{" "}
          / <span className="text-slate-300">{warframe.name}</span>
        </nav>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-50">
          {warframe.name}
        </h1>
        <p className="mt-1 text-xs text-slate-500" role="status">
          {dirty ? "Unsaved changes (saving arrives with sign-in)" : "New build"}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-slate-700 px-3 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={reactor}
            onChange={(e) => toggleReactor(e.target.checked)}
            className="h-4 w-4 accent-cyan-400"
          />
          Orokin Reactor
        </label>
        <button
          type="button"
          onClick={() => {
            if (!dirty || window.confirm("Clear this build and start over?")) reset();
          }}
          className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-cyan-300"
        >
          Reset
        </button>
      </div>
    </header>
  );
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

export function BuildEditor(props: { warframe: Warframe; mods: Mod[]; gameDataVersion: string }) {
  return (
    <EditorProvider
      warframe={props.warframe}
      mods={props.mods}
      gameDataVersion={props.gameDataVersion}
    >
      <UnsavedChangesGuard />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <EditorHeader />
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="space-y-6">
            <SlotGrid />
            <div className="grid gap-6 sm:grid-cols-2">
              <CapacityPanel />
              <FormaPanel />
            </div>
            <StatsPanel />
            <IssuesPanel />
            <CoveragePanel />
          </div>
          <div className="lg:sticky lg:top-6 lg:self-start">
            <SlotPanel />
          </div>
        </div>
      </div>
    </EditorProvider>
  );
}
