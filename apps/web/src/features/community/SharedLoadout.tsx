import type { BuildCalculationResult, EngineCatalog } from "@cephalon-forge/build-engine";
import { polarityLabel, RELATION_COLOR, SHARD_STYLE, slotLabel } from "@/components/builder/labels";
import { RankPips } from "@/components/builder/SlotParts";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass, ShardGem } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";

type SlotOf<K extends "slots" | "arcanes" | "shards"> = BuildCalculationResult[K][number];

function ModCard({ slot, catalog }: { slot: SlotOf<"slots">; catalog: EngineCatalog }) {
  const mod = slot.modId ? catalog.mods.get(slot.modId) : undefined;
  const forma = slot.polarity !== slot.defaultPolarity;
  return (
    <li className={`slot relative h-28 ${mod ? rarityClass(mod.rarity) : ""}`}>
      {mod && (
        <span className="absolute inset-0 overflow-hidden">
          <GameArt
            folder="mods"
            id={mod.id}
            eager
            className="h-full w-full object-cover object-[50%_30%]"
          />
          <span className="absolute inset-0 bg-linear-to-t from-slate-950 via-slate-950/60 to-slate-950/10" />
        </span>
      )}
      <span className="relative flex h-full flex-col justify-between p-2">
        <span className="flex items-start justify-between gap-1 text-xs">
          <span className="rounded-sm bg-slate-950/70 px-1 text-slate-300">
            {slotLabel(slot.slotId)}
          </span>
          <span
            className={`flex items-center gap-1 rounded-sm bg-slate-950/80 px-1 py-0.5 ${forma ? "text-amber-200" : "text-slate-300"}`}
          >
            {mod && slot.relation && (
              <span className={`font-mono ${RELATION_COLOR[slot.relation]}`}>
                {slot.drain < 0 ? `+${-slot.drain}` : slot.drain}
              </span>
            )}
            <PolarityGlyph polarity={slot.polarity} className="h-4 w-4" />
            <span className="sr-only">
              {polarityLabel(slot.polarity)}
              {forma ? ", Forma applied" : ""}
            </span>
          </span>
        </span>
        {mod ? (
          <span className="block text-center">
            <span className="block truncate text-sm font-semibold text-(--rarity)">{mod.name}</span>
            <span className="sr-only">
              rank {slot.rank} of {mod.maxRank}
            </span>
            <RankPips rank={slot.rank} max={mod.maxRank} />
          </span>
        ) : (
          <span className="text-center text-xs text-slate-500">Empty</span>
        )}
      </span>
    </li>
  );
}

function ArcaneCard({ slot, catalog }: { slot: SlotOf<"arcanes">; catalog: EngineCatalog }) {
  const arcane = slot.arcaneId ? catalog.arcanes.get(slot.arcaneId) : undefined;
  return (
    <li
      className={`slot relative flex h-28 flex-col justify-between p-2 ${arcane ? rarityClass(arcane.rarity) : ""}`}
    >
      <span className="text-xs text-slate-400">{slotLabel(slot.slotId)}</span>
      {arcane ? (
        <span className="block text-center">
          <GameArt
            folder="arcanes"
            id={arcane.id}
            eager
            className="mx-auto -mt-3 h-12 w-12 object-contain"
          />
          <span className="block truncate text-sm font-semibold text-(--rarity)">
            {arcane.name}
          </span>
          <span className="sr-only">
            rank {slot.rank} of {arcane.maxRank}
          </span>
          <RankPips rank={slot.rank} max={arcane.maxRank} />
        </span>
      ) : (
        <span className="text-center text-xs text-slate-500">Empty</span>
      )}
    </li>
  );
}

/** Every mod and arcane slot, for reading only. */
export function SharedSlots(props: { result: BuildCalculationResult; catalog: EngineCatalog }) {
  const { result, catalog } = props;
  const card = (s: SlotOf<"slots">) => <ModCard key={s.slotId} slot={s} catalog={catalog} />;
  const grid = "grid grid-cols-2 gap-3 sm:grid-cols-4";
  return (
    <section aria-label="Mods and arcanes" className="space-y-3">
      <ul className={grid}>
        {result.slots.filter((s) => s.kind !== "normal").map(card)}
        {result.arcanes.map((s) => (
          <ArcaneCard key={s.slotId} slot={s} catalog={catalog} />
        ))}
      </ul>
      <ul className={grid}>{result.slots.filter((s) => s.kind === "normal").map(card)}</ul>
    </section>
  );
}

export function SharedShards(props: { result: BuildCalculationResult; catalog: EngineCatalog }) {
  const shards = props.result.shards.flatMap((s) => {
    const shard = s.shardId ? props.catalog.shards.get(s.shardId) : undefined;
    const effect = shard?.effects.find((e) => e.id === s.effectId);
    return shard && effect ? [{ slotId: s.slotId, shard, effect }] : [];
  });
  if (shards.length === 0) return null;
  return (
    <section aria-labelledby="shards-heading" className="hud p-4">
      <h2 id="shards-heading" className="hud-title">
        Archon Shards
      </h2>
      <ul className="mt-3 space-y-2 text-sm">
        {shards.map(({ slotId, shard, effect }) => (
          <li key={slotId} className="flex items-center gap-3">
            <ShardGem shard={shard} className="h-10 w-10 shrink-0" />
            <span>
              <span className={`block font-medium ${SHARD_STYLE[shard.color].text}`}>
                {shard.name}
              </span>
              <span className="block text-xs text-slate-300">{effect.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
