"use client";

import { ChangeMarker } from "@/components/builder/ChangeMarker";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { modDrain, modFamily, STANDARD_POLARITIES, UNIVERSAL } from "@cephalon-forge/build-engine";
import {
  MODULAR_COMPANION_PARTS,
  type Companion,
  type CompanionMod,
  type CompanionPart,
  type CompanionPartKind,
} from "@cephalon-forge/shared";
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
import { CompanionBuildLoader, CompanionSaveControls } from "./CompanionSaveControls";
import { CompanionScorePanel } from "./CompanionScorePanel";
import {
  CompanionEditorProvider,
  useCompanionCalculation,
  useCompanionCatalog,
  useCompanionEditor,
} from "./CompanionEditorContext";

/** A weapon this companion can use, for the link to the weapon builder. */
export interface CompanionWeaponLink {
  id: string;
  name: string;
}

const CLASS_LABEL = { robotic: "Sentinel", beast: "Beast" } as const;
const PART_LABEL: Record<CompanionPartKind, string> = {
  core: "Core",
  gyro: "Gyro",
  bracket: "Bracket",
  stabilizer: "Stabilizer",
};
const STAT_NAMES = [
  ["health", "Health"],
  ["shield", "Shields"],
  ["armor", "Armor"],
] as const;

/** "+10% Health, −5% Armor" (doubled when gilded), "450 base Health", "Vazarin slot". */
function partSummary(part: CompanionPart, gilded: boolean, modName?: string): string {
  const bits: string[] = [];
  if (part.baseStats) {
    bits.push(STAT_NAMES.map(([id, label]) => `${part.baseStats![id]} ${label}`).join(", "));
  }
  for (const [id, label] of STAT_NAMES) {
    const v = part.statBonus[id] * (gilded ? 2 : 1);
    if (v !== 0)
      bits.push(`${v > 0 ? "+" : "−"}${Number((Math.abs(v) * 100).toFixed(1))}% ${label}`);
  }
  if (part.polarity) bits.push(`${polarityLabel(part.polarity)} slot`);
  if (modName) bits.push(`comes with ${modName}`);
  return bits.join(" · ") || "No stat changes";
}
function Header() {
  const companion = useCompanionEditor((s) => s.companion);
  const reactor = useCompanionEditor((s) => s.configuration.orokinReactor);
  const toggleReactor = useCompanionEditor((s) => s.toggleReactor);
  const reset = useCompanionEditor((s) => s.reset);
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/companions" className="hover:text-cyan-300">
              Companions
            </Link>{" "}
            / <span className="text-slate-300">{companion.name}</span>
          </nav>
          <h1 className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
            {companion.name}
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
            <CompanionSaveControls />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        <CompanionBuildLoader />
      </Suspense>
    </header>
  );
}

function CompanionCard() {
  const companion = useCompanionEditor((s) => s.companion);
  return (
    <div className="hud p-4">
      <div className="flex h-36 items-center justify-center">
        <GameArt
          folder="companions"
          id={companion.id}
          eager
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <p className="mt-2 text-center text-sm text-slate-400">
        {companion.modular ? "Robotic" : CLASS_LABEL[companion.class]} · {companion.type}
      </p>
    </div>
  );
}

/** A MOA's or Hound's parts, and whether it's gilded. */
function PartsPanel() {
  const companion = useCompanionEditor((s) => s.companion);
  const modular = useCompanionEditor((s) => s.configuration.modular);
  const choosePart = useCompanionEditor((s) => s.choosePart);
  const toggleGilded = useCompanionEditor((s) => s.toggleGilded);
  const { parts, modById } = useCompanionCatalog();
  if (!companion.modular || !modular) return null;
  const gilded = modular.gilded;
  return (
    <section aria-labelledby="parts-heading" className="hud p-4">
      <h2 id="parts-heading" className="hud-title">
        Parts
      </h2>
      <label className="mt-3 flex min-h-9 items-center gap-2 text-sm text-slate-200">
        <input
          type="checkbox"
          checked={gilded}
          onChange={(e) => toggleGilded(e.target.checked)}
          className="h-4 w-4 accent-cyan-400"
        />
        Gilded
      </label>
      <p className="text-xs text-slate-500">
        Gilding doubles the parts&apos; bonuses and allows Forma.
      </p>
      <div className="mt-3 space-y-3">
        {MODULAR_COMPANION_PARTS[companion.modular].map((kind) => {
          const options = parts.filter((p) => p.part === kind);
          const chosen = options.find((p) => p.id === modular[kind]);
          const precept = chosen?.preceptModId ? modById.get(chosen.preceptModId)?.name : undefined;
          return (
            <div key={kind} className="flex gap-3">
              <GameArt
                folder="companion-parts"
                id={chosen?.id ?? ""}
                className="h-12 w-12 shrink-0 object-contain"
                fallback={<span className="h-12 w-12 shrink-0" />}
              />
              <div className="min-w-0 flex-1">
                <label className="block text-xs text-slate-400" htmlFor={`part-${kind}`}>
                  {PART_LABEL[kind]}
                </label>
                <select
                  id={`part-${kind}`}
                  value={modular[kind] ?? ""}
                  onChange={(e) => choosePart(kind, e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {!chosen && <option value="">Choose…</option>}
                  {options.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {chosen && (
                  <p className="mt-1 text-xs text-slate-400">
                    {partSummary(chosen, gilded, precept)}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Health, shields and armour at rank 30, after mods. */
function CompanionStatsPanel() {
  const result = useCompanionCalculation();
  const companion = useCompanionEditor((s) => s.companion);
  const grows = companion.statsGrowWithRank;
  const note =
    companion.modular === "moa"
      ? "A MOA has 350 of each to start with; its Core and Gyro add to that."
      : companion.modular === "hound"
        ? "A Hound's Core sets its base stats; its Bracket adds to them."
        : grows
          ? "A sentinel's stats grow to 3.5× by rank 30."
          : "Beasts have their full stats from rank 0.";
  return (
    <section aria-labelledby="companion-stats-heading" className="hud p-4">
      <h2 id="companion-stats-heading" className="hud-title">
        Stats at rank 30
      </h2>
      <dl className="mt-3 space-y-2 text-sm">
        {result.statLines.map((line) => (
          <div key={line.statId} className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-400">{line.label}</dt>
            <dd className="relative font-mono text-slate-100">
              {Math.round(line.value)}
              <ChangeMarker value={Math.round(line.value)} />
              {line.partBonus !== 0 && (
                <span
                  className={`ml-2 text-xs ${line.partBonus > 0 ? "text-sky-300" : "text-rose-300"}`}
                  title="From its parts"
                >
                  {line.partBonus > 0 ? "+" : "−"}
                  {Number((Math.abs(line.partBonus) * 100).toFixed(1))}% parts
                </span>
              )}
              {line.bonus !== 0 && (
                <span className="ml-2 text-xs text-emerald-300">
                  {line.bonus > 0 ? "+" : ""}
                  {Math.round(line.bonus * 100)}%
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-slate-500">
        {note} Link mods add a share of your Warframe&apos;s stats, so they aren&apos;t counted
        here.
      </p>
    </section>
  );
}

/** Precepts in the order the companion uses them. */
function PreceptsPanel() {
  const { precepts } = useCompanionCalculation();
  return (
    <section aria-labelledby="precepts-heading" className="hud p-4">
      <h2 id="precepts-heading" className="hud-title">
        Precepts
      </h2>
      {precepts.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400">
          No precepts yet. Precepts are the companion&apos;s own abilities.
        </p>
      ) : (
        <ol className="mt-2 space-y-1 text-sm text-slate-200">
          {precepts.map((p, i) => (
            <li key={p.slotId}>
              <span className="font-mono text-slate-500">{i + 1}.</span> {p.name}{" "}
              <span className="text-xs text-slate-500">({slotLabel(p.slotId)})</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-xs text-slate-500">
        The companion prefers precepts in the top left slots, then reads along each row.
      </p>
    </section>
  );
}

/** Where to build the companion's weapon. */
function WeaponPanel({ weapons }: { weapons: CompanionWeaponLink[] }) {
  const companion = useCompanionEditor((s) => s.companion);
  if (weapons.length === 0) return null;
  const beast = companion.class === "beast";
  const hound = companion.modular === "hound";
  const heading = beast ? "Claws" : hound ? "Hound weapons" : "Robotic weapons";
  const text = beast
    ? "Its claws are built and saved on their own, like a melee weapon."
    : hound
      ? `This Model comes with ${weapons[0]?.name}, but any Hound can carry any of these. They're built and saved on their own.`
      : "Any sentinel or MOA can carry any of these. They're built and saved on their own.";
  return (
    <section aria-labelledby="companion-weapon-heading" className="hud p-4">
      <h2 id="companion-weapon-heading" className="hud-title">
        {heading}
      </h2>
      <p className="mt-2 text-sm text-slate-400">
        {text} The weapon builder can make whole builds for the weapon goals.
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {weapons.map((w) => (
          <li key={w.id}>
            <Link
              href={`/builder/weapon/${w.id}`}
              className="inline-flex min-h-9 items-center rounded-md border border-slate-700 px-3 text-sm text-cyan-200 hover:border-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-300"
            >
              Build {w.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ModSlot({ slotId, hasError }: { slotId: string; hasError: boolean }) {
  const slot = useCompanionCalculation().slots.find((s) => s.slotId === slotId)!;
  const selected = useCompanionEditor((s) => s.selectedSlotId === slotId);
  const selectSlot = useCompanionEditor((s) => s.selectSlot);
  const remove = useCompanionEditor((s) => s.remove);
  const { modById } = useCompanionCatalog();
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
              folder="companion-mods"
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
  const result = useCompanionCalculation();
  const errorSlots = new Set(result.errors.map((e) => e.slotId).filter(Boolean));
  return (
    <section aria-label="Mod slots" className="slot-wall">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {result.slots.map((s) => (
          <ModSlot key={s.slotId} slotId={s.slotId} hasError={errorSlots.has(s.slotId)} />
        ))}
      </div>
    </section>
  );
}

function SlotPanel() {
  const slotId = useCompanionEditor((s) => s.selectedSlotId);
  const changeRank = useCompanionEditor((s) => s.changeRank);
  const changePolarity = useCompanionEditor((s) => s.changePolarity);
  const remove = useCompanionEditor((s) => s.remove);
  const result = useCompanionCalculation();
  const { modById } = useCompanionCatalog();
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
          <p className="font-medium text-slate-100">
            {mod.name}
            {mod.isPrecept && <span className="ml-2 text-xs text-cyan-300">Precept</span>}
          </p>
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

type Filter = "all" | "precepts" | "other";

function Collection() {
  const selectedSlotId = useCompanionEditor((s) => s.selectedSlotId);
  const equip = useCompanionEditor((s) => s.equip);
  const { mods, modById } = useCompanionCatalog();
  const result = useCompanionCalculation();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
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
      .filter((m) => filter === "all" || (filter === "precepts") === m.isPrecept)
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.rankDescriptions?.at(-1)?.some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => Number(b.isPrecept) - Number(a.isPrecept) || a.name.localeCompare(b.name));
  }, [mods, query, filter]);

  const clashWith = (m: CompanionMod) =>
    others.find(
      (o) =>
        modFamily(o) === modFamily(m) ||
        o.incompatibleModIds.includes(m.id) ||
        m.incompatibleModIds.includes(o.id),
    );

  return (
    <section aria-label="Collection" className="hud collection p-3">
      <div className="flex flex-wrap items-center gap-x-2">
        <div role="group" aria-label="Collection type" className="flex max-w-full overflow-x-auto">
          {(
            [
              ["all", "All mods"],
              ["precepts", "Precepts"],
              ["other", "Other mods"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className="hud-tab"
            >
              {label}
            </button>
          ))}
        </div>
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
                aria-label={`${m.name}${m.isPrecept ? ", precept" : ""}, ${polarityLabel(m.polarity)}, ${clash ? `can't go with ${clash.name}` : `costs ${cost.drain} capacity`}. ${m.rankDescriptions?.at(-1)?.join(" ") ?? ""}`}
                onClick={() => equip(selectedSlotId, m.id, m.maxRank)}
                className="block w-full rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-35 disabled:grayscale"
              >
                <ModCardFace
                  mod={m}
                  folder="companion-mods"
                  cost={cost}
                  note={clash ? `Can't go with ${clash.name}` : m.isPrecept ? "Precept" : undefined}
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
  const dirty = useCompanionEditor((s) => s.dirty);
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
}: {
  column: "left" | "right";
  weapons: CompanionWeaponLink[];
}) {
  const result = useCompanionCalculation();
  return column === "left" ? (
    <>
      <PartsPanel />
      <CapacityPanel result={result} />
      <CompanionStatsPanel />
      <WeaponPanel weapons={weapons} />
    </>
  ) : (
    <>
      <SlotPanel />
      <PreceptsPanel />
      <CompanionScorePanel />
      <IssuesPanel result={result} />
      <CoveragePanel result={result} />
    </>
  );
}

export function CompanionEditor(props: {
  companion: Companion;
  mods: CompanionMod[];
  parts: CompanionPart[];
  weapons: CompanionWeaponLink[];
  gameDataVersion: string;
}) {
  return (
    <CompanionEditorProvider
      companion={props.companion}
      mods={props.mods}
      parts={props.parts}
      gameDataVersion={props.gameDataVersion}
    >
      <UnsavedChangesGuard />
      <div className="arsenal mx-auto max-w-[110rem] px-4 py-5 sm:px-6">
        <Header />
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)_20rem] 2xl:grid-cols-[25rem_minmax(0,1fr)_23rem]">
          {/* Stats stay on screen while you scroll the collection. */}
          <div className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:p-1 lg:-m-1 [scrollbar-width:thin]">
            <CompanionCard />
            <SidePanels column="left" weapons={props.weapons} />
          </div>
          <div className="min-w-0 space-y-4">
            <SlotGrid />
            <Collection />
          </div>
          <div className="space-y-4 lg:col-span-2 xl:col-span-1">
            <SidePanels column="right" weapons={props.weapons} />
          </div>
        </div>
      </div>
    </CompanionEditorProvider>
  );
}
