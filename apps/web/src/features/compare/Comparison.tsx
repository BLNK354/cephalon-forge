import type { ReactNode } from "react";
import {
  compareBuilds,
  scoreGoals,
  survivableLevel,
  type BuildCalculationResult,
  type ComparedItem,
  type ItemComparison,
  type StatComparison,
} from "@cephalon-forge/build-engine";
import { BUILD_GOALS, type Warframe } from "@cephalon-forge/shared";
import { SHARD_STYLE } from "@/components/builder/labels";
import { changeText, pct, signed, signedPct, statValue } from "@/components/builder/statText";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass, ShardGem } from "@/components/game/ItemCards";
import { engineCatalog as catalog } from "@/lib/engineCatalog";
import { SideBadge } from "./SideBadge";

interface Side {
  warframe: Warframe;
  reactor: boolean;
  result: BuildCalculationResult;
}

/** The two builds' numbers and loadouts, side by side. Rendered on the server. */
export function Comparison({ a, b }: { a: Side; b: Side }) {
  const sameWarframe = a.warframe.id === b.warframe.id;
  const { stats, mods, arcanes, shards } = compareBuilds(a.result, b.result, sameWarframe);
  const sections: [string, ItemComparison][] = [
    ["Mods", mods],
    ["Arcanes", arcanes],
    ["Archon Shards", shards],
  ];
  return (
    <div className="space-y-4">
      <NumbersTable a={a} b={b} stats={stats} sameWarframe={sameWarframe} />
      {sections.map(([title, items]) => (
        <Items key={title} title={title} items={items} a={a.result} b={b.result} />
      ))}
    </div>
  );
}

// ── Numbers ──────────────────────────────────────────────────────────────────

export interface Row {
  label: string;
  a: string;
  b: string;
  change: string;
  /** The build this row speaks for, if either. */
  better: "a" | "b" | null;
}

function statRow(s: StatComparison): Row {
  return {
    label: s.label,
    a: s.a ? statValue(s.a) : "—",
    b: s.b ? statValue(s.b) : "—",
    change: changeText(s.change),
    better: s.higher,
  };
}

/** A whole number. `goal` says whether more or less of it is better, if either is. */
export function countRow(label: string, a: number, b: number, goal: "more" | "less" | null): Row {
  const diff = b - a;
  const higher = diff > 0 ? "b" : "a";
  const lower = diff > 0 ? "a" : "b";
  return {
    label,
    a: String(a),
    b: String(b),
    change: diff === 0 ? "Same" : signed(diff),
    better: diff === 0 || !goal ? null : goal === "more" ? higher : lower,
  };
}

function energyCostRow(a: BuildCalculationResult, b: BuildCalculationResult): Row {
  const [x, y] = [a.stats.energyCostMultiplier ?? 1, b.stats.energyCostMultiplier ?? 1];
  return {
    label: "Energy cost",
    a: pct(x),
    b: pct(y),
    change: x === y ? "Same" : signedPct(y - x),
    better: x === y ? null : x < y ? "a" : "b",
  };
}

function NumbersTable(props: { a: Side; b: Side; stats: StatComparison[]; sameWarframe: boolean }) {
  const { stats } = props;
  const [a, b] = [props.a.result, props.b.result];
  const group = (g: StatComparison["group"]) => stats.filter((s) => s.group === g).map(statRow);
  const yesNo = (value: boolean) => (value ? "Yes" : "No");
  const scoresB = scoreGoals(b).scores;
  const scoreRows = scoreGoals(a).scores.map((s, i) =>
    countRow(BUILD_GOALS[s.goal], s.score, scoresB[i]!.score, "more"),
  );
  const level = (side: Side) => survivableLevel(side.warframe, side.result).level;
  const groups: [string, Row[]][] = [
    ["Survival", [countRow("Max level", level(props.a), level(props.b), "more")]],
    ["Abilities", [...group("ability"), energyCostRow(a, b)]],
    ["Bonuses", [...group("survivability"), ...group("movement")]],
    [
      "Investment",
      [
        countRow("Forma", a.forma.total, b.forma.total, "less"),
        {
          label: "Orokin Reactor",
          a: yesNo(props.a.reactor),
          b: yesNo(props.b.reactor),
          change: props.a.reactor === props.b.reactor ? "Same" : "Differs",
          better: null,
        },
        countRow("Capacity left", a.capacity.remaining, b.capacity.remaining, null),
        countRow("Problems", a.errors.length, b.errors.length, "less"),
      ],
    ],
    ["Goal scores, out of 100", scoreRows],
  ];
  return (
    <RowsTable
      groups={groups}
      note={
        <>
          {props.sameWarframe
            ? "Health, Shields, Energy and Armor show bonuses, not totals."
            : "These are different Warframes. Health, Shields, Energy and Armor bonuses add to each one's own base value, so they aren't compared."}{" "}
          Max level is the highest enemy level a build survives without abilities or healing. Goal
          scores are a guide, based on the calculated stats alone. They don&apos;t know how strong a
          Warframe&apos;s abilities are. More of a stat isn&apos;t always better for a build.
          Effects marked &ldquo;not calculated&rdquo; below aren&apos;t in these numbers.
        </>
      }
    />
  );
}

export function RowsTable(props: { groups: [string, Row[]][]; note: ReactNode }) {
  const { groups } = props;
  return (
    <section aria-labelledby="numbers-heading" className="hud p-4">
      <h2 id="numbers-heading" className="hud-title">
        Numbers
      </h2>
      <table className="mt-3 w-full table-fixed text-sm">
        <thead>
          <tr className="text-xs text-slate-400">
            <th scope="col" className="w-[34%] py-1 text-left font-normal">
              <span className="sr-only">Stat</span>
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              <SideBadge side="a" />
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              <SideBadge side="b" />
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              B vs. A
            </th>
          </tr>
        </thead>
        {groups.map(([title, rows]) => (
          <tbody key={title} className="divide-y divide-slate-800 border-t border-slate-700">
            <tr>
              <th
                scope="rowgroup"
                colSpan={4}
                className="pt-3 pb-1 text-left text-xs font-semibold tracking-wide text-slate-400 uppercase"
              >
                {title}
              </th>
            </tr>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="py-1.5 pr-2 text-left font-normal text-slate-300">
                  {r.label}
                </th>
                <td className={`py-1.5 text-right font-mono ${valueClass(r.better === "a")}`}>
                  {r.a}
                </td>
                <td className={`py-1.5 text-right font-mono ${valueClass(r.better === "b")}`}>
                  {r.b}
                </td>
                <td
                  className={`py-1.5 text-right font-mono ${
                    r.better === "b"
                      ? "text-emerald-300"
                      : r.better === "a"
                        ? "text-rose-300"
                        : "text-slate-400"
                  }`}
                >
                  {r.change}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <div className="mt-3 text-xs text-slate-400">{props.note}</div>
    </section>
  );
}

const valueClass = (better: boolean) => (better ? "font-semibold text-slate-50" : "text-slate-300");

// ── Items ────────────────────────────────────────────────────────────────────

type Described = { name: string; art: ReactNode; tone: string };
type WithCoverage = Pick<BuildCalculationResult, "coverage">;

/** What one build has and the other doesn't. Weapon builds pass their own `describe`. */
export function Items(props: {
  title: string;
  items: ItemComparison;
  a: WithCoverage;
  b: WithCoverage;
  describe?: (item: ComparedItem) => Described;
  /** For items only in B, when B names them differently (another weapon's Riven). */
  describeB?: (item: ComparedItem) => Described;
}) {
  const describe = props.describe ?? describeWarframeItem;
  const describeB = props.describeB ?? describe;
  const { title, items } = props;
  const { both, onlyA, onlyB } = items;
  if (both.length + onlyA.length + onlyB.length === 0) return null;
  const id = `${title.toLowerCase().replaceAll(" ", "-")}-heading`;
  return (
    <section aria-labelledby={id} className="hud p-4">
      <h2 id={id} className="hud-title">
        {title}
      </h2>
      {onlyA.length + onlyB.length === 0 ? (
        <p className="mt-2 text-sm text-slate-300">Both builds use the same ones.</p>
      ) : (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Only side="a" items={onlyA} result={props.a} describe={describe} />
          <Only side="b" items={onlyB} result={props.b} describe={describeB} />
        </div>
      )}
      {both.length > 0 && (
        <div className="mt-4 border-t border-slate-800 pt-3">
          <h3 className="text-sm font-medium text-slate-300">In both</h3>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {both.map(({ a, b }) => (
              <li key={a.slotId} className="rounded border border-slate-700 px-2 py-1">
                {describe(a).name}
                {a.rank !== b.rank && (
                  <span className="ml-2 text-xs text-amber-200">
                    rank {a.rank} in A, {b.rank} in B
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function describeWarframeItem(item: ComparedItem): Described {
  const art = "h-12 w-12 shrink-0 rounded-sm";
  const mod = catalog.mods.get(item.id);
  if (mod) {
    return {
      name: mod.name,
      tone: `${rarityClass(mod.rarity)} text-(--rarity)`,
      art: <GameArt folder="mods" id={mod.id} className={`${art} object-cover`} />,
    };
  }
  const arcane = catalog.arcanes.get(item.id);
  if (arcane) {
    return {
      name: arcane.name,
      tone: `${rarityClass(arcane.rarity)} text-(--rarity)`,
      art: <GameArt folder="arcanes" id={arcane.id} className={`${art} object-contain`} />,
    };
  }
  const shard = catalog.shards.get(item.id);
  if (shard) {
    return {
      name: shard.name,
      tone: SHARD_STYLE[shard.color].text,
      art: <ShardGem shard={shard} className={art} />,
    };
  }
  return { name: "Unknown item", tone: "text-slate-300", art: null };
}

/** What one build has and the other doesn't, with what each does. */
function Only(props: {
  side: "a" | "b";
  items: ComparedItem[];
  result: WithCoverage;
  describe: (item: ComparedItem) => Described;
}) {
  const { describe } = props;
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-medium text-slate-300">
        Only in <SideBadge side={props.side} />
      </h3>
      {props.items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400">Nothing.</p>
      ) : (
        <ul className="mt-2 space-y-3">
          {props.items.map((item) => {
            const { name, art, tone } = describe(item);
            const effects = props.result.coverage.filter((c) => c.slotId === item.slotId && c.text);
            return (
              <li key={item.slotId} className="flex gap-3 text-sm">
                {art}
                <div className="min-w-0">
                  <p className={`font-medium ${tone}`}>
                    {name}
                    {!item.effectId && (
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        rank {item.rank}
                      </span>
                    )}
                  </p>
                  <ul className="text-xs text-slate-300">
                    {effects.map((c, i) => (
                      <li key={i}>
                        {c.text}
                        {c.implementation !== "implemented" && (
                          <span className="text-slate-400"> (not calculated)</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
