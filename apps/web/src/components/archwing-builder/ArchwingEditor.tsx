"use client";

import { ChangeMarker } from "@/components/builder/ChangeMarker";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  modDrain,
  modFamily,
  STANDARD_POLARITIES,
  UNIVERSAL,
  VEHICLES,
  type VehicleItem,
  type VehicleKind,
} from "@cephalon-forge/build-engine";
import type { ArchwingMod, KDrivePart } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { ModCardFace, rarityClass } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { CapacityPanel, IssuesPanel } from "@/components/builder/StatusPanels";
import { CoveragePanel } from "@/components/builder/StatsPanel";
import { EmptyHint, RankControl, RemoveButton } from "@/components/builder/PanelParts";
import { RankPips, slotState, UnequipButton } from "@/components/builder/SlotParts";
import {
  polarityLabel,
  RELATION_COLOR,
  RELATION_TEXT,
  slotLabel,
} from "@/components/builder/labels";
import { ArchwingBuildLoader, ArchwingSaveControls } from "./ArchwingSaveControls";
import { ArchwingScorePanel } from "./ArchwingScorePanel";
import {
  ArchwingEditorProvider,
  isScoredVehicle,
  useArchwingCalculation,
  useArchwingEditor,
  useArchwingCatalog,
  useVehicle,
} from "./ArchwingEditorContext";

/** An arch-gun or arch-melee, for the links to the weapon builder. */
export interface ArchWeaponLink {
  id: string;
  name: string;
  slot: "arch-gun" | "arch-melee";
}

function Header() {
  const vehicle = useVehicle();
  const archwing = useArchwingEditor((s) => s.archwing);
  const reactor = useArchwingEditor((s) => s.configuration.orokinReactor);
  const toggleReactor = useArchwingEditor((s) => s.toggleReactor);
  const reset = useArchwingEditor((s) => s.reset);
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href={vehicle.listHref} className="hover:text-cyan-300">
              {vehicle.plural}
            </Link>{" "}
            / <span className="text-slate-300">{archwing.name}</span>
          </nav>
          <h1 className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
            {archwing.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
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
              if (window.confirm("Remove all mods and Forma from this build?")) reset();
            }}
            className="min-h-10 rounded-md border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            Clear build
          </button>
        </div>
        <div className="w-full sm:ml-auto sm:w-auto">
          <Suspense fallback={null}>
            <ArchwingSaveControls />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        <ArchwingBuildLoader />
      </Suspense>
    </header>
  );
}

function ArchwingCard() {
  const vehicle = useVehicle();
  const archwing = useArchwingEditor((s) => s.archwing);
  return (
    <div className="hud p-4">
      <div className="flex h-36 items-center justify-center">
        <GameArt
          folder={vehicle.folder}
          id={archwing.id}
          eager
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <p className="mt-2 text-center text-sm text-slate-400">
        {vehicle.label} · Mastery {archwing.masteryRequirement}
      </p>
    </div>
  );
}

const percent = (v: number) => `${Math.round(v * 1000) / 10}%`;

const STAT_NOTES: Record<VehicleKind, string> = {
  archwing: "Since Update 34, Health, Shield, Energy and Armor mods multiply the max rank values.",
  necramech:
    "Since Update 34, Health, Shield, Energy and Armor mods multiply the max rank values. Ranks 31 to 40 add only mod capacity. Necramech Intrinsics (+25% Health and Shields at rank 9) aren't counted.",
  "k-drive":
    "Every K-Drive has the same stats: its parts only change its look. Double jump height starts at 0, so Poppin' Vert isn't shown as a number; Vapor Trail's boost only counts while it uses energy, and trick mods aren't counted.",
};

/** The vehicle's stats at max rank, after mods: survival, movement and ability stats. */
function ArchwingStatsPanel() {
  const { kind } = useVehicle();
  const result = useArchwingCalculation();
  const groups = [
    ["survival", "Survival"],
    ["movement", "Movement"],
    ["ability", "Abilities"],
  ] as const;
  return (
    <section aria-labelledby="archwing-stats-heading" className="hud p-4">
      <h2 id="archwing-stats-heading" className="hud-title">
        Stats at rank {VEHICLES[kind].rank}
      </h2>
      {groups
        .filter(([group]) => result.statLines.some((l) => l.group === group))
        .map(([group, title]) => (
          <div key={group} className="mt-3">
            <h3 className="text-xs tracking-wide text-slate-500 uppercase">{title}</h3>
            <dl className="mt-1 space-y-1.5 text-sm">
              {result.statLines
                .filter((l) => l.group === group)
                .map((line) => (
                  <div key={line.statId} className="flex items-baseline justify-between gap-3">
                    <dt className="text-slate-400">{line.label}</dt>
                    <dd className="relative font-mono text-slate-100">
                      <ChangeMarker
                        value={line.value}
                        lowerIsBetter={line.unit === "seconds"}
                        format={(c) =>
                          line.unit === "percent"
                            ? percent(c)
                            : line.unit === "multiplier"
                              ? c.toFixed(2)
                              : String(Math.round(c * 100) / 100)
                        }
                      />
                      {line.unit === "percent"
                        ? percent(line.value)
                        : line.unit === "multiplier"
                          ? `${line.value.toFixed(2)}×`
                          : line.unit === "seconds"
                            ? `${line.value} s`
                            : kind === "k-drive"
                              ? line.value
                              : Math.round(line.value)}
                      {line.bonus !== 0 && line.unit !== "percent" && (
                        <span className="ml-2 text-xs text-emerald-300">
                          {line.bonus > 0 ? "+" : ""}
                          {Math.round(line.bonus * 1000) / 10}%
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
          </div>
        ))}
      <p className="mt-3 text-xs text-slate-500">
        {isScoredVehicle(kind) && (
          <>Energy costs {percent(result.stats.energyCostMultiplier)} of normal. </>
        )}
        {STAT_NOTES[kind]}
      </p>
    </section>
  );
}

function AbilitiesPanel() {
  const archwing = useArchwingEditor((s) => s.archwing);
  if (!("abilities" in archwing)) return null;
  return (
    <section aria-labelledby="archwing-abilities-heading" className="hud p-4">
      <h2 id="archwing-abilities-heading" className="hud-title">
        Abilities
      </h2>
      <ol className="mt-2 space-y-2 text-sm">
        {archwing.abilities.map((a, i) => (
          <li key={a.id}>
            <span className="font-mono text-slate-500">{i + 1}.</span>{" "}
            <span className="text-slate-100">{a.name}</span>
            <p className="text-xs text-slate-400">{a.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Where to build the arch-guns and arch-melee it carries. A Necramech carries only an arch-gun. */
function ArchWeaponsPanel({ weapons }: { weapons: ArchWeaponLink[] }) {
  const { kind } = useVehicle();
  const [picked, setShown] = useState<"arch-gun" | "arch-melee">("arch-gun");
  const shown = kind === "necramech" ? "arch-gun" : picked;
  if (weapons.length === 0) return null;
  return (
    <section aria-labelledby="arch-weapons-heading" className="hud p-4">
      <h2 id="arch-weapons-heading" className="hud-title">
        Arch weapons
      </h2>
      {kind === "necramech" ? (
        <p className="mt-2 text-sm text-slate-400">
          A Necramech fires an arch-gun with its heavy weapon numbers. It&apos;s built and saved on
          its own; in a loadout, the Necramech uses the heavy weapon.
        </p>
      ) : (
        <p className="mt-2 text-sm text-slate-400">
          Any Archwing carries one arch-gun and one arch-melee. They&apos;re built and saved on
          their own; an arch-gun also works as a heavy weapon in normal missions.
        </p>
      )}
      <div
        role="group"
        aria-label="Arch weapon type"
        className={`mt-2 flex ${kind === "necramech" ? "hidden" : ""}`}
      >
        {(
          [
            ["arch-gun", "Arch-guns"],
            ["arch-melee", "Arch-melee"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={shown === value}
            onClick={() => setShown(value)}
            className="hud-tab"
          >
            {label}
          </button>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {weapons
          .filter((w) => w.slot === shown)
          .map((w) => (
            <li key={w.id}>
              <Link
                href={`/builder/weapon/${w.id}`}
                className="inline-flex min-h-9 items-center rounded-md border border-slate-700 px-3 text-sm text-cyan-200 hover:border-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-300"
              >
                {w.name}
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}

const PART_LABELS = { nose: "Noses", reactor: "Reactors", jet: "Jets" } as const;

/** A K-Drive's other parts. They're cosmetic, so they're listed, not saved. */
function KDrivePartsPanel({ parts }: { parts: KDrivePart[] }) {
  if (parts.length === 0) return null;
  return (
    <section aria-labelledby="kdrive-parts-heading" className="hud p-4">
      <h2 id="kdrive-parts-heading" className="hud-title">
        Parts
      </h2>
      <p className="mt-2 text-sm text-slate-400">
        The board names the K-Drive. Any nose, reactor and jet fit any board, and none of them
        changes its stats, so they aren&apos;t part of the build.
      </p>
      {(["nose", "reactor", "jet"] as const).map((kind) => (
        <div key={kind} className="mt-3">
          <h3 className="text-xs tracking-wide text-slate-500 uppercase">{PART_LABELS[kind]}</h3>
          <ul className="mt-1 flex flex-wrap gap-2">
            {parts
              .filter((p) => p.part === kind)
              .map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-1.5 rounded-md border border-slate-800 py-0.5 pr-2 pl-0.5 text-sm text-slate-300"
                >
                  <GameArt folder="kdrive-parts" id={p.id} className="h-7 w-7 object-contain" />
                  {p.name}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function ModSlot({ slotId, hasError }: { slotId: string; hasError: boolean }) {
  const slot = useArchwingCalculation().slots.find((s) => s.slotId === slotId)!;
  const selected = useArchwingEditor((s) => s.selectedSlotId === slotId);
  const selectSlot = useArchwingEditor((s) => s.selectSlot);
  const remove = useArchwingEditor((s) => s.remove);
  const { modById } = useArchwingCatalog();
  const { modFolder } = useVehicle();
  const mod = slot.modId ? modById.get(slot.modId) : undefined;
  const formaApplied = slot.polarity !== slot.defaultPolarity;
  const noDrop = { over: false, blocked: false };
  return (
    <div className="group relative hover:z-10">
      <button
        type="button"
        onClick={() => selectSlot(slotId)}
        aria-pressed={selected}
        aria-label={`${slotLabel(slotId)}: ${mod ? `${mod.name} rank ${slot.rank}` : "empty"}, ${polarityLabel(slot.polarity)}${hasError ? ", has a problem" : ""}`}
        className={`slot h-28 w-full text-left ${mod ? rarityClass(mod.rarity) : ""} ${slotState({ selected, hasError, drop: noDrop, ready: false, dragging: false })}`}
      >
        {mod && (
          <span key={mod.id} className="slot-fill absolute inset-0 overflow-hidden">
            <GameArt
              folder={modFolder}
              id={mod.id}
              eager
              className="h-full w-full object-cover object-[50%_30%]"
            />
            <span className="absolute inset-0 bg-linear-to-t from-slate-950 via-slate-950/60 to-slate-950/10" />
          </span>
        )}
        <span className="relative flex h-full flex-col justify-between p-2">
          <span className="flex items-start justify-between gap-1 text-xs">
            <span
              className={mod ? "rounded-sm bg-slate-950/70 px-1 text-slate-300" : "text-slate-400"}
            >
              {slotLabel(slotId)}
            </span>
            <span
              title={`${polarityLabel(slot.polarity)}${formaApplied ? " (Forma applied)" : ""}`}
              className={`flex items-center gap-1 rounded-sm bg-slate-950/80 px-1 py-0.5 ${formaApplied ? "forma-applied text-amber-200" : "text-slate-300"}`}
            >
              {mod && slot.relation && (
                <span className={`font-mono ${RELATION_COLOR[slot.relation]}`}>{slot.drain}</span>
              )}
              <PolarityGlyph polarity={slot.polarity} className="h-4 w-4" />
            </span>
          </span>
          {mod ? (
            <span className="block text-center">
              <span className="block truncate text-sm font-semibold text-(--rarity)">
                {mod.name}
              </span>
              <RankPips rank={slot.rank} max={mod.maxRank} />
            </span>
          ) : (
            <span className="flex flex-1 items-center justify-center text-slate-700">
              <PolarityGlyph polarity={slot.polarity} className="h-10 w-10" />
            </span>
          )}
        </span>
      </button>
      {mod && <UnequipButton name={mod.name} onClick={() => remove(slotId)} />}
    </div>
  );
}

function SlotGrid() {
  const result = useArchwingCalculation();
  const errorSlots = new Set(result.errors.map((e) => e.slotId).filter(Boolean));
  return (
    <section aria-label="Mod slots" className="slot-wall">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {result.slots.map((s) => (
          <ModSlot key={s.slotId} slotId={s.slotId} hasError={errorSlots.has(s.slotId)} />
        ))}
      </div>
    </section>
  );
}

function SlotPanel() {
  const slotId = useArchwingEditor((s) => s.selectedSlotId);
  const changeRank = useArchwingEditor((s) => s.changeRank);
  const changePolarity = useArchwingEditor((s) => s.changePolarity);
  const remove = useArchwingEditor((s) => s.remove);
  const result = useArchwingCalculation();
  const { modById } = useArchwingCatalog();
  const slot = result.slots.find((s) => s.slotId === slotId);
  if (!slot) return null;
  const mod = slot.modId ? modById.get(slot.modId) : undefined;
  const slotErrors = result.errors.filter((e) => e.slotId === slotId);
  const choices = [...STANDARD_POLARITIES, UNIVERSAL];
  return (
    <section aria-labelledby="slot-panel-heading" className="hud space-y-4 p-4">
      <h2 id="slot-panel-heading" className="hud-title">
        {slotLabel(slotId)} slot
      </h2>
      {slotErrors.length > 0 && (
        <ul className="space-y-1 text-sm text-rose-300" role="alert">
          {slotErrors.map((e) => (
            <li key={e.code + e.message}>{e.message}</li>
          ))}
        </ul>
      )}
      {mod ? (
        <div className="space-y-3">
          <p className="font-medium text-slate-100">{mod.name}</p>
          {slot.relation && (
            <p className="text-xs text-slate-400">
              Costs {slot.drain} capacity · {RELATION_TEXT[slot.relation]}
            </p>
          )}
          {mod.maxRank > 0 && (
            <RankControl
              rank={slot.rank}
              maxRank={mod.maxRank}
              onChange={(r) => changeRank(slotId, r)}
            />
          )}
          <ul className="space-y-1 text-sm text-slate-300">
            {(mod.rankDescriptions?.[slot.rank] ?? []).map((line) => (
              <li key={line} className="whitespace-pre-line">
                {line}
              </li>
            ))}
          </ul>
          <RemoveButton onClick={() => remove(slotId)}>Remove {mod.name}</RemoveButton>
        </div>
      ) : (
        <EmptyHint>Pick a mod from the collection below.</EmptyHint>
      )}
      <fieldset>
        <legend className="text-sm font-medium text-slate-300">Polarity (Forma)</legend>
        <div className="mt-2 grid grid-cols-4 gap-1">
          {choices.map((p) => (
            <button
              key={p}
              type="button"
              title={polarityLabel(p)}
              aria-label={polarityLabel(p)}
              aria-pressed={slot.polarity === p}
              onClick={() => changePolarity(slotId, p === slot.defaultPolarity ? null : p)}
              className="flex h-10 items-center justify-center rounded border border-slate-700 text-slate-300 hover:border-amber-200 focus-visible:outline-2 focus-visible:outline-amber-200 aria-pressed:border-amber-200/70 aria-pressed:bg-amber-200/10 aria-pressed:text-amber-100"
            >
              <PolarityGlyph polarity={p} className="h-5 w-5" />
            </button>
          ))}
        </div>
        {slot.polarity !== slot.defaultPolarity && (
          <button
            type="button"
            onClick={() => changePolarity(slotId, null)}
            className="mt-2 text-xs text-slate-400 underline hover:text-slate-200"
          >
            Back to {slot.defaultPolarity ? polarityLabel(slot.defaultPolarity) : "no polarity"}
          </button>
        )}
      </fieldset>
    </section>
  );
}

function Collection() {
  const selectedSlotId = useArchwingEditor((s) => s.selectedSlotId);
  const equip = useArchwingEditor((s) => s.equip);
  const { mods, modById } = useArchwingCatalog();
  const vehicle = useVehicle();
  const result = useArchwingCalculation();
  const [query, setQuery] = useState("");
  const slotPolarity = result.slots.find((s) => s.slotId === selectedSlotId)?.polarity ?? null;

  const others = useMemo(
    () =>
      result.slots.flatMap((s) => {
        const m = s.modId && s.slotId !== selectedSlotId ? modById.get(s.modId) : undefined;
        return m ? [m] : [];
      }),
    [result.slots, selectedSlotId, modById],
  );

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mods
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.rankDescriptions?.at(-1)?.some((t) => t.toLowerCase().includes(q)),
      )
      .sort(
        (a, b) =>
          Number(a.sourceFlags.isAugment) - Number(b.sourceFlags.isAugment) ||
          a.name.localeCompare(b.name),
      );
  }, [mods, query]);

  const clashWith = (m: ArchwingMod) => others.find((o) => modFamily(o) === modFamily(m));

  return (
    <section aria-label="Collection" className="hud collection p-3">
      <div className="flex flex-wrap items-center gap-x-2">
        <h2 className="hud-title">{vehicle.label} mods</h2>
        <p className="ml-auto text-xs text-slate-400">
          For <span className="text-cyan-200">{slotLabel(selectedSlotId)}</span>
        </p>
      </div>
      <input
        type="search"
        aria-label="Add a mod"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or effect"
        className="mt-2 w-full rounded border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
      />
      <p className="mt-2 text-xs text-slate-400" role="status" aria-live="polite">
        {candidates.length} mod{candidates.length === 1 ? "" : "s"} · cost shown at max rank in this
        slot
      </p>
      <ul className="collection-list">
        {candidates.map((m) => {
          const cost = modDrain(m, m.maxRank, slotPolarity);
          const clash = clashWith(m);
          return (
            <li key={m.id} className="collection-card">
              <button
                type="button"
                disabled={Boolean(clash)}
                aria-label={`${m.name}, ${polarityLabel(m.polarity)}, ${clash ? `can't go with ${clash.name}` : `costs ${cost.drain} capacity`}. ${m.rankDescriptions?.at(-1)?.join(" ") ?? ""}`}
                onClick={() => equip(selectedSlotId, m.id, m.maxRank)}
                className="block w-full rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-35 disabled:grayscale"
              >
                <ModCardFace
                  mod={m}
                  folder={vehicle.modFolder}
                  cost={cost}
                  note={clash ? `Can't go with ${clash.name}` : undefined}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Warns before leaving the page with unsaved edits. */
function UnsavedChangesGuard() {
  const dirty = useArchwingEditor((s) => s.dirty);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  return null;
}

function SidePanels({
  column,
  weapons,
  parts,
}: {
  column: "left" | "right";
  weapons: ArchWeaponLink[];
  parts: KDrivePart[];
}) {
  const result = useArchwingCalculation();
  const { kind } = useVehicle();
  return column === "left" ? (
    <>
      <CapacityPanel result={result} />
      <ArchwingStatsPanel />
      <AbilitiesPanel />
      <ArchWeaponsPanel weapons={weapons} />
      <KDrivePartsPanel parts={parts} />
    </>
  ) : (
    <>
      <SlotPanel />
      {isScoredVehicle(kind) && <ArchwingScorePanel />}
      <IssuesPanel result={result} />
      <CoveragePanel result={result} />
    </>
  );
}

export function ArchwingEditor(props: {
  /** Archwing unless given; Necramechs and K-Drives share this builder. */
  kind?: VehicleKind;
  archwing: VehicleItem;
  mods: ArchwingMod[];
  weapons: ArchWeaponLink[];
  /** A K-Drive's cosmetic parts, listed for reference. */
  parts?: KDrivePart[];
  gameDataVersion: string;
}) {
  return (
    <ArchwingEditorProvider
      kind={props.kind ?? "archwing"}
      archwing={props.archwing}
      mods={props.mods}
      gameDataVersion={props.gameDataVersion}
    >
      <UnsavedChangesGuard />
      <div className="arsenal mx-auto max-w-[110rem] px-4 py-5 sm:px-6">
        <Header />
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem] 2xl:grid-cols-[25rem_minmax(0,1fr)_23rem]">
          {/* Stats stay on screen while you scroll the collection. */}
          <div className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:p-1 lg:-m-1 [scrollbar-width:thin]">
            <ArchwingCard />
            <SidePanels column="left" weapons={props.weapons} parts={props.parts ?? []} />
          </div>
          <div className="min-w-0 space-y-4">
            <SlotGrid />
            <Collection />
          </div>
          <div className="space-y-4 lg:col-span-2 xl:col-span-1">
            <SidePanels column="right" weapons={props.weapons} parts={props.parts ?? []} />
          </div>
        </div>
      </div>
    </ArchwingEditorProvider>
  );
}
