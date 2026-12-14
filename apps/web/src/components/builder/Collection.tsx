"use client";

import { useDroppable } from "@dnd-kit/core";
import { useMemo, useState, type ReactNode } from "react";
import {
  auraBonus,
  isPickable,
  modDrain,
  modFamily,
  STANDARD_POLARITIES,
  type SlotKind,
} from "@cephalon-forge/build-engine";
import type { Mod } from "@cephalon-forge/shared";
import { ArcaneCardFace, ModCardFace, ShardCardFace, ShardGem } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { tiltHandlers } from "@/components/game/tilt";
import { COLLECTION_DROP_ID, type DragItem } from "./drag";
import { useDragItem } from "./DragLayer";
import { useCalculation, useEditor, useEditorCatalog } from "./EditorContext";
import { polarityLabel, slotLabel } from "./labels";

const TABS = [
  { id: "aura", label: "Auras" },
  { id: "mod", label: "Mods" },
  { id: "exilus", label: "Exilus" },
  { id: "augment", label: "Augments" },
  { id: "arcane", label: "Arcanes" },
  { id: "shard", label: "Shards" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** The tabs a normal mod slot can take from. */
type ModTab = Extract<Tab, "mod" | "exilus" | "augment">;
const isModTab = (tab: Tab): tab is ModTab =>
  tab === "mod" || tab === "exilus" || tab === "augment";

function tabFor(kind: SlotKind | undefined, slotId: string, modTab: ModTab): Tab {
  if (kind === "normal") return modTab;
  if (kind) return kind;
  return slotId.startsWith("arcane") ? "arcane" : "shard";
}

/**
 * Whether a mod is listed under a tab. Mods made for certain Warframes are the augments: the
 * source's own augment flag is set on nearly everything. Some are Exilus mods too, and are
 * under both.
 */
function inModTab(mod: Mod, tab: ModTab): boolean {
  const augment = mod.compatibility.kind === "warframe-specific";
  if (tab === "augment") return augment;
  if (tab === "exilus") return mod.sourceFlags.isUtility;
  return !augment && !mod.sourceFlags.isUtility;
}

/** One card in the collection: press it to use it in the selected slot, or drag it to any slot. */
function CollectionCard(props: {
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

function CardList(props: { count: number; noun: string; hint: string; children: ReactNode }) {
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

function ModCards(props: {
  kind: SlotKind;
  /** Null lists every mod that fits the slot. */
  modTab: ModTab | null;
  query: string;
  polarity: string;
}) {
  const { kind, modTab, query, polarity } = props;
  const selectedSlotId = useEditor((s) => s.selectedSlotId);
  const warframe = useEditor((s) => s.warframe);
  const equip = useEditor((s) => s.equip);
  const { mods, modById } = useEditorCatalog();
  const result = useCalculation();
  const slotPolarity = result.slots.find((s) => s.slotId === selectedSlotId)?.polarity ?? null;

  const equippedFamilies = useMemo(() => {
    const families = new Set<string>();
    for (const s of result.slots) {
      const m = s.modId && s.slotId !== selectedSlotId ? modById.get(s.modId) : undefined;
      if (m) families.add(modFamily(m));
    }
    return families;
  }, [result.slots, selectedSlotId, modById]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    // 2: the name starts with the search, 1: contains it, 0: only the effect might match.
    const nameHit = (name: string) => {
      const at = name.toLowerCase().indexOf(q);
      return at === 0 ? 2 : at > 0 ? 1 : 0;
    };
    return mods
      .filter((m) => isPickable(m, kind, warframe))
      .filter((m) => !modTab || inModTab(m, modTab))
      .filter((m) => !polarity || m.polarity === polarity)
      .filter(
        (m) =>
          nameHit(m.name) || m.rankDescriptions?.at(-1)?.some((t) => t.toLowerCase().includes(q)),
      )
      .sort(
        // Best name match first, so typing "vitality" shows Vitality before Umbral Vitality.
        (a, b) => nameHit(b.name) - nameHit(a.name) || a.name.localeCompare(b.name),
      );
  }, [mods, modTab, query, polarity, kind, warframe]);

  return (
    <CardList count={candidates.length} noun="mod" hint="cost shown at max rank in this slot">
      {candidates.map((m) => {
        const cost =
          kind === "aura"
            ? auraBonus(m, m.maxRank, slotPolarity)
            : modDrain(m, m.maxRank, slotPolarity);
        const used = equippedFamilies.has(modFamily(m));
        const costText =
          cost.drain < 0 ? `adds ${-cost.drain} capacity` : `costs ${cost.drain} capacity`;
        return (
          <CollectionCard
            key={m.id}
            item={{ type: "mod", id: m.id }}
            used={used}
            label={`${m.name}, ${polarityLabel(m.polarity)}, ${used ? "already equipped, or a variant of it is" : costText}. ${m.rankDescriptions?.at(-1)?.join(" ") ?? ""}`}
            onPick={() => equip(selectedSlotId, m.id, m.maxRank)}
          >
            <ModCardFace
              mod={m}
              cost={cost}
              note={used ? "Equipped, or a variant is" : undefined}
            />
          </CollectionCard>
        );
      })}
    </CardList>
  );
}

function ArcaneCards({ query }: { query: string }) {
  const selectedSlotId = useEditor((s) => s.selectedSlotId);
  const equipArcane = useEditor((s) => s.equipArcane);
  const { arcanes } = useEditorCatalog();
  const result = useCalculation();
  const elsewhere = new Set(
    result.arcanes.filter((s) => s.slotId !== selectedSlotId).map((s) => s.arcaneId),
  );
  // Search the effect text too: "Ability Strength" is often what people look for.
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return arcanes.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.rankDescriptions.at(-1)!.some((t) => t.toLowerCase().includes(q)),
    );
  }, [arcanes, query]);

  return (
    <CardList count={candidates.length} noun="arcane" hint="effects shown at max rank">
      {candidates.map((a) => {
        const used = elsewhere.has(a.id);
        return (
          <CollectionCard
            key={a.id}
            item={{ type: "arcane", id: a.id }}
            used={used}
            label={`${a.name}, ${used ? "already in the other slot" : a.rankDescriptions.at(-1)!.join(" ")}`}
            onPick={() => equipArcane(selectedSlotId, a.id, a.maxRank)}
          >
            <ArcaneCardFace arcane={a} note={used ? "In the other slot" : undefined} />
          </CollectionCard>
        );
      })}
    </CardList>
  );
}

function ShardCards() {
  const selectedSlotId = useEditor((s) => s.selectedSlotId);
  const draftShard = useEditor((s) => s.draftShard);
  const selectSlot = useEditor((s) => s.selectSlot);
  const socketShard = useEditor((s) => s.socketShard);
  const draft = useEditor((s) => (s.shardDraft?.slotId === selectedSlotId ? s.shardDraft : null));
  const { shards, shardById } = useEditorCatalog();
  const placed = draft ? shardById.get(draft.shardId) : undefined;

  // The shard is in the slot; finish the job right here instead of in the side panel.
  if (placed) {
    return (
      <div className="mt-3">
        <div className="flex items-center gap-3">
          <ShardGem shard={placed} className="h-12 w-12" />
          <p className="text-sm text-slate-200">Choose an effect for the {placed.name}</p>
          <button
            type="button"
            onClick={() => selectSlot(selectedSlotId)}
            className="ml-auto min-h-9 shrink-0 rounded border border-slate-700 px-3 text-sm text-slate-300 hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            Back
          </button>
        </div>
        <ul className="mt-2 grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2 lg:max-h-none">
          {placed.effects.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => socketShard(selectedSlotId, { shardId: placed.id, effectId: e.id })}
                className="min-h-10 w-full rounded border border-slate-700 px-3 py-2 text-left text-sm text-slate-200 hover:border-amber-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
              >
                {e.text}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <CardList count={shards.length} noun="shard" hint="place one, then choose its effect">
      {shards.map((s) => (
        <CollectionCard
          key={s.id}
          item={{ type: "shard", id: s.id }}
          label={`Place ${s.name}`}
          onPick={() => draftShard(selectedSlotId, s.id)}
        >
          <ShardCardFace shard={s} />
        </CollectionCard>
      ))}
    </CardList>
  );
}

/** Everything that can go in the selected slot. Dropping an equipped item here removes it. */
export function Collection() {
  const selectedSlotId = useEditor((s) => s.selectedSlotId);
  const selectSlot = useEditor((s) => s.selectSlot);
  const result = useCalculation();
  const [query, setQuery] = useState("");
  const [polarity, setPolarity] = useState("");
  const [modTab, setModTab] = useState<ModTab>("mod");
  const { setNodeRef, isOver, active } = useDroppable({ id: COLLECTION_DROP_ID });
  const held = active?.data.current as DragItem | undefined;
  const removing = Boolean(held && "from" in held && held.from);

  const kind = result.slots.find((s) => s.slotId === selectedSlotId)?.kind;
  const tab = tabFor(kind, selectedSlotId, modTab);

  /** Opens a tab, selecting its first empty slot unless the selected one can use it. */
  function openTab(next: Tab) {
    setQuery("");
    if (isModTab(next)) setModTab(next);
    // With the Exilus slot taken, its mods can still go in the normal slot that's selected.
    const exilusSlot = result.slots.find((s) => s.kind === "exilus");
    const toExilus = next === "exilus" && (kind !== "normal" || !exilusSlot?.modId);
    if (kind === "normal" && isModTab(next) && !toExilus) return;
    const slotKind = next === "aura" ? "aura" : toExilus ? "exilus" : "normal";
    const slots =
      next === "arcane"
        ? result.arcanes.map((s) => ({ id: s.slotId, empty: !s.arcaneId }))
        : next === "shard"
          ? result.shards.map((s) => ({ id: s.slotId, empty: !s.shardId }))
          : result.slots
              .filter((s) => s.kind === slotKind)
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
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => tab !== t.id && openTab(t.id)}
              className="hud-tab"
            >
              {t.label}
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

      {tab !== "shard" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label={tab === "arcane" ? "Add an arcane" : "Add a mod"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or effect"
            className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          {isModTab(tab) && (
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
      )}

      {kind ? (
        <ModCards
          kind={kind}
          // Searching from Mods finds every mod that fits, so nothing seems to be missing.
          modTab={kind === "normal" && !(modTab === "mod" && query.trim()) ? modTab : null}
          query={query}
          polarity={isModTab(tab) ? polarity : ""}
        />
      ) : tab === "arcane" ? (
        <ArcaneCards query={query} />
      ) : (
        <ShardCards />
      )}
    </section>
  );
}
