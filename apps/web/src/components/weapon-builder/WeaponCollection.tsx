"use client";

import { useDroppable } from "@dnd-kit/core";
import { useMemo, useState, type ReactNode } from "react";
import {
  auraBonus,
  isWeaponModPickable,
  rivenClass,
  modDrain,
  modFamily,
  MODULAR_ARCANE_SLOT,
  STANDARD_POLARITIES,
  type WeaponSlotKind,
} from "@cephalon-forge/build-engine";
import { ArcaneCardFace, ModCardFace } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { tiltHandlers } from "@/components/game/tilt";
import { COLLECTION_DROP_ID, type DragItem } from "@/components/builder/drag";
import { useDragItem } from "@/components/builder/DragLayer";
import { polarityLabel, slotLabel } from "@/components/builder/labels";
import { isArchSlot, RIVEN_MOD_ID } from "@cephalon-forge/shared";
import { RivenCardFace, rivenLines, rivenName } from "./RivenEditor";
import { useWeaponCalculation, useWeaponCatalog, useWeaponEditor } from "./WeaponEditorContext";

/** The build's Riven, first in the Mods tab: equip it, or type one in. */
function RivenCard() {
  const weapon = useWeaponEditor((s) => s.weapon);
  const riven = useWeaponEditor((s) => s.configuration.riven);
  const selectedSlotId = useWeaponEditor((s) => s.selectedSlotId);
  const equipRiven = useWeaponEditor((s) => s.equipRiven);
  const openRivenEditor = useWeaponEditor((s) => s.openRivenEditor);
  const result = useWeaponCalculation();
  const slot = result.slots.find((s) => s.slotId === selectedSlotId);
  // Companion weapon and arch weapon Rivens aren't supported yet.
  if (!slot || slot.kind !== "normal" || weapon.companion || isArchSlot(weapon.slot)) return null;
  const name = rivenName(weapon);
  if (!riven) {
    return (
      <li className="collection-card">
        <button
          type="button"
          onClick={() => openRivenEditor(true)}
          className="flex h-full min-h-28 w-full flex-col items-center justify-center rounded-md border border-dashed border-violet-300/50 p-2 text-sm text-violet-200 hover:border-violet-200 hover:bg-violet-300/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
        >
          Add a Riven
        </button>
      </li>
    );
  }
  const here = slot.modId === RIVEN_MOD_ID;
  const cost = modDrain(
    { baseDrain: riven.drain - riven.rank, polarity: riven.polarity },
    riven.rank,
    slot.polarity,
  ).drain;
  return (
    <li className="collection-card space-y-1">
      <button
        type="button"
        disabled={here}
        aria-label={`${name}, ${polarityLabel(riven.polarity)}, ${here ? "in this slot" : `costs ${cost} capacity`}. ${rivenLines(riven, rivenClass(weapon)).join(" ")}`}
        onClick={() => equipRiven(selectedSlotId)}
        className="block w-full rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:opacity-50"
      >
        <RivenCardFace
          riven={riven}
          weapon={weapon}
          cost={cost}
          note={here ? "In this slot" : undefined}
        />
      </button>
      <button
        type="button"
        onClick={() => openRivenEditor(true)}
        className="w-full text-center text-xs text-violet-200 underline hover:text-violet-100"
      >
        Edit Riven
      </button>
    </li>
  );
}

type Tab = "stance" | "mod" | "exilus" | "arcane";
const TAB_LABEL: Record<Tab, string> = {
  stance: "Stances",
  mod: "Mods",
  exilus: "Exilus",
  arcane: "Arcanes",
};

function Card(props: {
  item: DragItem;
  label: string;
  used?: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  const { dragRef, handlers, isDragging } = useDragItem(
    `${props.item.type}:${props.item.id}`,
    props.item,
    props.used,
  );
  return (
    <li className="collection-card" {...tiltHandlers}>
      <button
        ref={dragRef}
        {...handlers}
        type="button"
        disabled={props.used}
        aria-label={props.label}
        onClick={props.onPick}
        className={`tilt block w-full rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-35 disabled:grayscale ${isDragging ? "opacity-30" : ""}`}
      >
        {props.children}
      </button>
    </li>
  );
}

function List(props: { count: number; noun: string; hint: string; children: ReactNode }) {
  return (
    <>
      <p className="mt-2 text-xs text-slate-400" role="status" aria-live="polite">
        {props.count} {props.noun}
        {props.count === 1 ? "" : "s"} · {props.hint}
      </p>
      <ul className="collection-list">{props.children}</ul>
    </>
  );
}

function ModCards(props: { kind: WeaponSlotKind; tab: Tab; query: string; polarity: string }) {
  const { kind, tab, query, polarity } = props;
  const selectedSlotId = useWeaponEditor((s) => s.selectedSlotId);
  const weapon = useWeaponEditor((s) => s.weapon);
  const equip = useWeaponEditor((s) => s.equip);
  const { mods, modById } = useWeaponCatalog();
  const result = useWeaponCalculation();
  const slotPolarity = result.slots.find((s) => s.slotId === selectedSlotId)?.polarity ?? null;

  // Mods in other slots, to grey out their variants and the mods that clash with them.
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
    const nameHit = (name: string) => {
      const at = name.toLowerCase().indexOf(q);
      return at === 0 ? 2 : at > 0 ? 1 : 0;
    };
    return (
      mods
        .filter((m) => isWeaponModPickable(m, kind, weapon))
        // Exilus mods can go in normal slots too; the Mods tab lists the rest.
        .filter((m) => tab !== "mod" || q || !m.sourceFlags.isUtility)
        .filter((m) => !polarity || m.polarity === polarity)
        .filter(
          (m) =>
            nameHit(m.name) || m.rankDescriptions?.at(-1)?.some((t) => t.toLowerCase().includes(q)),
        )
        .sort((a, b) => nameHit(b.name) - nameHit(a.name) || a.name.localeCompare(b.name))
    );
  }, [mods, tab, query, polarity, kind, weapon]);

  return (
    <List count={candidates.length} noun="mod" hint="cost shown at max rank in this slot">
      {tab === "mod" && <RivenCard />}
      {candidates.map((m) => {
        const cost =
          kind === "stance"
            ? auraBonus(m, m.maxRank, slotPolarity)
            : modDrain(m, m.maxRank, slotPolarity);
        const clash = others.find(
          (o) =>
            modFamily(o) === modFamily(m) ||
            o.incompatibleModIds.includes(m.id) ||
            m.incompatibleModIds.includes(o.id),
        );
        const costText =
          cost.drain < 0 ? `adds ${-cost.drain} capacity` : `costs ${cost.drain} capacity`;
        return (
          <Card
            key={m.id}
            item={{ type: "mod", id: m.id }}
            used={Boolean(clash)}
            label={`${m.name}, ${polarityLabel(m.polarity)}, ${clash ? `can't go with ${clash.name}` : costText}. ${m.rankDescriptions?.at(-1)?.join(" ") ?? ""}`}
            onPick={() => equip(selectedSlotId, m.id, m.maxRank)}
          >
            <ModCardFace
              mod={m}
              folder="weapon-mods"
              cost={cost}
              note={clash ? `Can't go with ${clash.name}` : undefined}
            />
          </Card>
        );
      })}
    </List>
  );
}

function ArcaneCards({ query }: { query: string }) {
  const selectedSlotId = useWeaponEditor((s) => s.selectedSlotId);
  const equipArcane = useWeaponEditor((s) => s.equipArcane);
  const { arcanes } = useWeaponCatalog();
  // A Kitgun's or Zaw's own slot takes only Kitgun or Zaw arcanes; the usual slot the rest.
  const own = selectedSlotId === MODULAR_ARCANE_SLOT;
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return arcanes.filter(
      (a) =>
        Boolean(a.modular) === own &&
        (a.name.toLowerCase().includes(q) ||
          a.rankDescriptions.at(-1)!.some((t) => t.toLowerCase().includes(q))),
    );
  }, [arcanes, query, own]);
  return (
    <List count={candidates.length} noun="arcane" hint="effects shown at max rank">
      {candidates.map((a) => (
        <Card
          key={a.id}
          item={{ type: "arcane", id: a.id }}
          label={`${a.name}, ${a.rankDescriptions.at(-1)!.join(" ")}`}
          onPick={() => equipArcane(selectedSlotId, a.id, a.maxRank)}
        >
          <ArcaneCardFace arcane={a} folder="weapon-arcanes" />
        </Card>
      ))}
    </List>
  );
}

/** Everything that can go in the selected slot. Dropping an equipped item here removes it. */
export function WeaponCollection() {
  const weapon = useWeaponEditor((s) => s.weapon);
  const selectedSlotId = useWeaponEditor((s) => s.selectedSlotId);
  const selectSlot = useWeaponEditor((s) => s.selectSlot);
  const result = useWeaponCalculation();
  const [query, setQuery] = useState("");
  const [polarity, setPolarity] = useState("");
  const { setNodeRef, isOver, active } = useDroppable({ id: COLLECTION_DROP_ID });
  const held = active?.data.current as DragItem | undefined;
  const removing = Boolean(held && "from" in held && held.from);

  const kind = result.slots.find((s) => s.slotId === selectedSlotId)?.kind;
  const tab: Tab = kind === undefined ? "arcane" : kind === "normal" ? "mod" : kind;
  const tabs: Tab[] = [
    ...(result.slots.some((s) => s.kind === "stance") ? (["stance"] as const) : []),
    "mod",
    ...(result.slots.some((s) => s.kind === "exilus") ? (["exilus"] as const) : []),
    ...(result.arcanes.length ? (["arcane"] as const) : []),
  ];
  const tabLabel = (t: Tab) => (t === "stance" && weapon.companion ? "Postures" : TAB_LABEL[t]);

  /** Opens a tab by selecting its first empty slot. */
  function openTab(next: Tab) {
    setQuery("");
    const slots =
      next === "arcane"
        ? result.arcanes.map((s) => ({ id: s.slotId, empty: !s.arcaneId }))
        : result.slots
            .filter((s) => s.kind === (next === "mod" ? "normal" : next))
            .map((s) => ({ id: s.slotId, empty: !s.modId }));
    const target = slots.find((s) => s.empty) ?? slots[0];
    if (target) selectSlot(target.id);
  }

  return (
    <section
      ref={setNodeRef}
      aria-label="Collection"
      className={`hud collection p-3 ${removing ? "collection-remove" : ""} ${removing && isOver ? "collection-remove-over" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-2">
        <div role="group" aria-label="Collection type" className="flex max-w-full overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => tab !== t && openTab(t)}
              className="hud-tab"
            >
              {tabLabel(t)}
            </button>
          ))}
        </div>
        {removing ? (
          <p className="ml-auto text-sm text-rose-200">Drop here to unequip</p>
        ) : (
          <p className="ml-auto text-xs text-slate-400">
            For <span className="text-cyan-200">{slotLabel(selectedSlotId)}</span>
          </p>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label={tab === "arcane" ? "Add an arcane" : "Add a mod"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or effect"
          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        {tab !== "arcane" && (
          <div role="group" aria-label="Filter by polarity" className="hidden gap-1 sm:flex">
            {STANDARD_POLARITIES.slice(0, 4).map((p) => (
              <button
                key={p}
                type="button"
                title={polarityLabel(p)}
                aria-label={`Only ${polarityLabel(p)}`}
                aria-pressed={polarity === p}
                onClick={() => setPolarity(polarity === p ? "" : p)}
                className="flex h-9 w-9 items-center justify-center rounded border border-slate-700 text-slate-300 hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-cyan-300 aria-pressed:border-cyan-300 aria-pressed:bg-cyan-300/10 aria-pressed:text-cyan-200"
              >
                <PolarityGlyph polarity={p} className="h-5 w-5" />
              </button>
            ))}
          </div>
        )}
      </div>
      {kind ? (
        <ModCards kind={kind} tab={tab} query={query} polarity={polarity} />
      ) : (
        <ArcaneCards query={query} />
      )}
    </section>
  );
}
