import type { Arcane, Mod, Shard } from "@cephalon-forge/shared";
import type { SlotRelation } from "@cephalon-forge/build-engine";
import { RELATION_COLOR, SHARD_STYLE } from "@/components/builder/labels";
import type { ArtFolder } from "@/lib/gameArt";
import { GameArt } from "./GameArt";
import { PolarityGlyph } from "./PolarityGlyph";

/** Sets `--rarity`, which the card styles in globals.css use for their metal trim. */
export function rarityClass(rarity: string): string {
  return `rarity-${rarity.toLowerCase()}`;
}

/** Face of a mod card, as seen in the collection and while dragging. */
export function ModCardFace(props: {
  mod: Pick<Mod, "id" | "name" | "rarity" | "polarity" | "rankDescriptions">;
  /** Weapon mods keep their pictures in their own folder. */
  folder?: ArtFolder;
  cost?: { drain: number; relation: SlotRelation };
  note?: string;
}) {
  const { mod, cost } = props;
  return (
    <span className={`card-face ${rarityClass(mod.rarity)} flex h-40 flex-col justify-end`}>
      <GameArt
        folder={props.folder ?? "mods"}
        id={mod.id}
        className="absolute inset-0 h-full w-full object-cover"
        fallback={<span className="absolute inset-0 bg-slate-800" />}
      />
      <span className="absolute inset-0 bg-linear-to-t from-slate-950 via-slate-950/55 to-transparent" />
      <span className="absolute top-1.5 right-1.5 flex items-center gap-1 rounded-sm bg-slate-950/85 px-1.5 py-0.5 text-xs">
        {cost && (
          <span className={`font-mono ${RELATION_COLOR[cost.relation]}`}>
            {cost.drain < 0 ? `+${-cost.drain}` : cost.drain}
          </span>
        )}
        <PolarityGlyph polarity={mod.polarity} className="h-3.5 w-3.5 text-slate-200" />
      </span>
      <span className="relative px-2 pb-2 text-center">
        <span className="block text-[13px] leading-tight font-semibold text-(--rarity)">
          {mod.name}
        </span>
        <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-300">
          {props.note ?? mod.rankDescriptions?.at(-1)?.join(" ")}
        </span>
      </span>
    </span>
  );
}

export function ArcaneCardFace(props: {
  arcane: Pick<Arcane, "id" | "name" | "rarity" | "rankDescriptions">;
  folder?: ArtFolder;
  note?: string;
}) {
  const { arcane } = props;
  return (
    <span
      className={`card-face ${rarityClass(arcane.rarity)} flex h-40 flex-col items-center justify-end bg-slate-900`}
    >
      <GameArt
        folder={props.folder ?? "arcanes"}
        id={arcane.id}
        className="absolute top-2 h-20 w-20 object-contain"
      />
      <span className="relative px-2 pb-2 text-center">
        <span className="block text-[13px] leading-tight font-semibold text-(--rarity)">
          {arcane.name.replace(/^Arcane /, "")}
        </span>
        <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-300">
          {props.note ?? arcane.rankDescriptions.at(-1)?.[0]}
        </span>
      </span>
    </span>
  );
}

/** A shard's gem, drawn in its color when there's no art. */
export function ShardGem(props: { shard: Shard; className: string }) {
  return (
    <GameArt
      folder="shards"
      id={props.shard.id}
      className={`${props.className} object-contain`}
      fallback={
        <span className={`${props.className} flex items-center justify-center`}>
          <span
            className={`h-1/2 w-1/2 rotate-45 ${SHARD_STYLE[props.shard.color].gem} ${props.shard.tauforged ? "ring-2 ring-amber-100/80" : ""}`}
          />
        </span>
      }
    />
  );
}

export function ShardCardFace({ shard }: { shard: Shard }) {
  const style = SHARD_STYLE[shard.color];
  return (
    <span
      className={`card-face flex h-32 flex-col items-center justify-end bg-slate-900 ${shard.tauforged ? "rarity-rare" : "rarity-uncommon"}`}
    >
      <ShardGem shard={shard} className="h-20 w-20" />
      <span className="px-2 pb-2 text-center text-[13px] leading-tight">
        <span className={`block font-semibold ${style.text}`}>{style.label}</span>
        <span className="block text-[11px] text-slate-400">
          {shard.tauforged ? "Tauforged" : "Standard"}
        </span>
      </span>
    </span>
  );
}
