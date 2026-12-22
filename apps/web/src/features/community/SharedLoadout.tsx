import type {
  ArchwingCalculationResult,
  VehicleCatalog,
  BuildCalculationResult,
  CompanionCalculationResult,
  CompanionCatalog,
  EngineCatalog,
  WeaponCalculationResult,
  WeaponCatalog,
} from "@cephalon-forge/build-engine";
import { RIVEN_MOD_ID, type Weapon } from "@cephalon-forge/shared";
import { polarityLabel, RELATION_COLOR, SHARD_STYLE, slotLabel } from "@/components/builder/labels";
import { RankPips } from "@/components/builder/SlotParts";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass, ShardGem } from "@/components/game/ItemCards";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import type { ArtFolder } from "@/lib/gameArt";

type SlotOf<K extends "slots" | "arcanes" | "shards"> = BuildCalculationResult[K][number];
type ModSlot = Pick<
  SlotOf<"slots">,
  "slotId" | "rank" | "polarity" | "defaultPolarity" | "relation" | "drain"
>;
interface ShownItem {
  id: string;
  name: string;
  rarity: string;
  maxRank: number;
}

function ModCard(props: { slot: ModSlot; mod: ShownItem | undefined; folder: ArtFolder }) {
  const { slot, mod } = props;
  const forma = slot.polarity !== slot.defaultPolarity;
  return (
    <li className={`slot relative h-28 ${mod ? rarityClass(mod.rarity) : ""}`}>
      {mod && (
        <span className="absolute inset-0 overflow-hidden">
          <GameArt
            folder={props.folder}
            id={mod.id}
            eager
            className="h-full w-full object-cover object-[50%_30%]"
            fallback={
              <span className="absolute inset-0 bg-linear-to-b from-violet-900/70 to-slate-950" />
            }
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

function ArcaneCard(props: {
  slot: Pick<SlotOf<"arcanes">, "slotId" | "rank">;
  arcane: ShownItem | undefined;
  folder: ArtFolder;
}) {
  const { slot, arcane } = props;
  return (
    <li
      className={`slot relative flex h-28 flex-col justify-between p-2 ${arcane ? rarityClass(arcane.rarity) : ""}`}
    >
      <span className="text-xs text-slate-400">{slotLabel(slot.slotId)}</span>
      {arcane ? (
        <span className="block text-center">
          <GameArt
            folder={props.folder}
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
  const card = (s: SlotOf<"slots">) => (
    <ModCard
      key={s.slotId}
      slot={s}
      mod={s.modId ? catalog.mods.get(s.modId) : undefined}
      folder="mods"
    />
  );
  const grid = "grid grid-cols-2 gap-3 sm:grid-cols-4";
  return (
    <section aria-label="Mods and arcanes" className="space-y-3">
      <ul className={grid}>
        {result.slots.filter((s) => s.kind !== "normal").map(card)}
        {result.arcanes.map((s) => (
          <ArcaneCard
            key={s.slotId}
            slot={s}
            arcane={s.arcaneId ? catalog.arcanes.get(s.arcaneId) : undefined}
            folder="arcanes"
          />
        ))}
      </ul>
      <ul className={grid}>{result.slots.filter((s) => s.kind === "normal").map(card)}</ul>
    </section>
  );
}

/** A weapon build's stance, Exilus, mod and arcane slots, for reading only. */
export function SharedWeaponSlots(props: {
  weapon: Weapon;
  result: WeaponCalculationResult;
  catalog: WeaponCatalog;
}) {
  const { weapon, result, catalog } = props;
  const modOf = (modId: string | null): ShownItem | undefined =>
    modId === RIVEN_MOD_ID
      ? // The Riven shows like a mod: its own name and colour, no picture, ranks to 8.
        { id: RIVEN_MOD_ID, name: `${weapon.familyName} Riven`, rarity: "Riven", maxRank: 8 }
      : modId
        ? catalog.weaponMods.get(modId)
        : undefined;
  const card = (s: WeaponCalculationResult["slots"][number]) => (
    <ModCard key={s.slotId} slot={s} mod={modOf(s.modId)} folder="weapon-mods" />
  );
  const grid = "grid grid-cols-2 gap-3 sm:grid-cols-4";
  const m = result.modular;
  return (
    <section aria-label="Mods and arcanes" className="space-y-3">
      {m && (
        <p className="text-sm text-slate-300">
          <span className="text-slate-400">Parts: </span>
          {m.grip.name} grip · {m.loader ? `${m.loader.name} loader` : `${m.link?.name} link`} ·{" "}
          {m.gilded ? "gilded" : "not gilded"}
        </p>
      )}
      <ul className={grid}>
        {result.slots.filter((s) => s.kind !== "normal").map(card)}
        {result.arcanes.map((s) => (
          <ArcaneCard
            key={s.slotId}
            slot={s}
            arcane={s.arcaneId ? catalog.weaponArcanes.get(s.arcaneId) : undefined}
            folder="weapon-arcanes"
          />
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

/** A companion build's mod slots, for reading only. */
export function SharedCompanionSlots(props: {
  result: CompanionCalculationResult;
  catalog: CompanionCatalog;
}) {
  return (
    <section aria-label="Mods" className="space-y-3">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {props.result.slots.map((s) => (
          <ModCard
            key={s.slotId}
            slot={s}
            mod={s.modId ? props.catalog.companionMods.get(s.modId) : undefined}
            folder="companion-mods"
          />
        ))}
      </ul>
    </section>
  );
}

/** An Archwing's, Necramech's or K-Drive's mods. */
export function SharedArchwingSlots(props: {
  result: ArchwingCalculationResult;
  catalog: VehicleCatalog;
}) {
  return (
    <section aria-label="Mods" className="space-y-3">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {props.result.slots.map((s) => (
          <ModCard
            key={s.slotId}
            slot={s}
            mod={s.modId ? props.catalog.mods.get(s.modId) : undefined}
            folder={
              props.result.equipment === "necramech"
                ? "necramech-mods"
                : props.result.equipment === "k-drive"
                  ? "kdrive-mods"
                  : "archwing-mods"
            }
          />
        ))}
      </ul>
    </section>
  );
}
