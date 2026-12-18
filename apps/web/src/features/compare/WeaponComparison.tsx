import {
  compareWeaponItems,
  scoreWeaponGoals,
  SCORE_COMBO,
  type ComparedItem,
  type WeaponCalculationResult,
  type WeaponEngineInput,
  type WeaponStatLine,
} from "@cephalon-forge/build-engine";
import { RIVEN_MOD_ID, WEAPON_GOALS, type Weapon } from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { rarityClass } from "@/components/game/ItemCards";
import { formatWeaponStat } from "@/components/weapon-builder/WeaponStatsPanel";
import { weaponEngineCatalog as catalog } from "@/lib/engineCatalog";
import { countRow, Items, RowsTable, type Row } from "./Comparison";

interface Side {
  weapon: Weapon;
  input: WeaponEngineInput;
  result: WeaponCalculationResult;
}

/** A signed difference in the stat's own unit: "+12%", "−0.4 s". */
function changeText(diff: number, unit: WeaponStatLine["unit"]): string {
  if (Math.abs(diff) < 1e-9) return "Same";
  const text = formatWeaponStat(Math.abs(diff), unit);
  return `${diff > 0 ? "+" : "−"}${text}`;
}

/** Two numbers where more (or, for times, less) is better. */
function numberRow(
  label: string,
  a: number | null,
  b: number | null,
  unit: WeaponStatLine["unit"],
): Row {
  const show = (v: number | null) => formatWeaponStat(v, unit);
  if (a === null || b === null) {
    return { label, a: show(a), b: show(b), change: "—", better: null };
  }
  const diff = b - a;
  const lowerIsBetter = unit === "seconds";
  const better = Math.abs(diff) < 1e-9 ? null : diff > 0 !== lowerIsBetter ? "b" : "a";
  return { label, a: show(a), b: show(b), change: changeText(diff, unit), better };
}

/** Names an item. Rivens are named after the weapon on the side that has them. */
function describe(weapon: Weapon) {
  return (item: ComparedItem) => {
    const art = "h-12 w-12 shrink-0 rounded-sm";
    if (item.id === RIVEN_MOD_ID) {
      return {
        name: `${weapon.familyName} Riven`,
        tone: "rarity-riven text-(--rarity)",
        art: <span className={`${art} bg-violet-900/70`} />,
      };
    }
    const mod = catalog.weaponMods.get(item.id);
    if (mod) {
      return {
        name: mod.name,
        tone: `${rarityClass(mod.rarity)} text-(--rarity)`,
        art: <GameArt folder="weapon-mods" id={mod.id} className={`${art} object-cover`} />,
      };
    }
    const arcane = catalog.weaponArcanes.get(item.id);
    if (arcane) {
      return {
        name: arcane.name,
        tone: `${rarityClass(arcane.rarity)} text-(--rarity)`,
        art: <GameArt folder="weapon-arcanes" id={arcane.id} className={`${art} object-contain`} />,
      };
    }
    return { name: "Unknown item", tone: "text-slate-300", art: null };
  };
}

/** Two weapon builds of the same kind, side by side. Rendered on the server. */
export function WeaponComparison({ a, b }: { a: Side; b: Side }) {
  const [x, y] = [a.result, b.result];
  const sameWeapon = a.weapon.id === b.weapon.id;

  const statIds = [...new Set([...x.statLines, ...y.statLines].map((l) => l.statId))];
  const line = (r: WeaponCalculationResult, id: string) =>
    r.statLines.find((l) => l.statId === id) ?? null;
  const arsenal = statIds.map((id) => {
    const [la, lb] = [line(x, id), line(y, id)];
    const shown = (la ?? lb)!;
    return numberRow(shown.label, la?.value ?? null, lb?.value ?? null, shown.unit);
  });

  const damage: Row[] = [
    numberRow(
      x.equipment === "melee" ? "Average hit" : "Average shot",
      x.numbers.averageShot,
      y.numbers.averageShot,
      "number",
    ),
    numberRow("Burst damage per second", x.numbers.burstDps, y.numbers.burstDps, "number"),
    numberRow("Sustained (with reloads)", x.numbers.sustainedDps, y.numbers.sustainedDps, "number"),
    numberRow(
      "Status effects per second",
      x.numbers.statusPerSecond,
      y.numbers.statusPerSecond,
      "number",
    ),
  ].filter((r) => r.a !== "—" || r.b !== "—");
  if (x.melee?.heavyAttack || y.melee?.heavyAttack) {
    damage.push(
      numberRow(
        "Heavy attack, critical hits averaged",
        x.melee?.heavyAttack?.averageHit ?? null,
        y.melee?.heavyAttack?.averageHit ?? null,
        "number",
      ),
    );
  }

  const yesNo = (value: boolean) => (value ? "Yes" : "No");
  const [catalystA, catalystB] = [
    a.input.configuration.orokinReactor,
    b.input.configuration.orokinReactor,
  ];
  const investment: Row[] = [
    countRow("Forma", x.forma.total, y.forma.total, "less"),
    {
      label: "Orokin Catalyst",
      a: yesNo(catalystA),
      b: yesNo(catalystB),
      change: catalystA === catalystB ? "Same" : "Differs",
      better: null,
    },
    countRow("Capacity left", x.capacity.remaining, y.capacity.remaining, null),
    countRow("Problems", x.errors.length, y.errors.length, "less"),
  ];

  const scoresA = scoreWeaponGoals(a.input, catalog)?.scores ?? [];
  const scoresB = scoreWeaponGoals(b.input, catalog)?.scores ?? [];
  const scores = scoresA.flatMap((s) => {
    const other = scoresB.find((o) => o.goal === s.goal);
    return other ? [countRow(WEAPON_GOALS[s.goal], s.score, other.score, "more")] : [];
  });

  const groups: [string, Row[]][] = [
    ["Arsenal", arsenal],
    ["Damage", damage],
    ["Investment", investment],
    ["Goal scores, out of 100", scores],
  ];
  const { mods, arcanes } = compareWeaponItems(x, y);
  return (
    <div className="space-y-4">
      <RowsTable
        groups={groups}
        note={
          <>
            {sameWeapon
              ? "Both builds are for the same weapon."
              : `These are different weapons: ${a.weapon.name} and ${b.weapon.name}. Each one's numbers start from its own base stats.`}{" "}
            Damage has no enemies, armour or conditions, and critical hits are averaged in. Melee
            numbers use a 1× combo; goal scores use {SCORE_COMBO}×, against each unmodded weapon.
            Scores are a guide. Effects marked &ldquo;not calculated&rdquo; below aren&apos;t in
            these numbers.
          </>
        }
      />
      <Items
        title="Mods"
        items={mods}
        a={x}
        b={y}
        describe={describe(a.weapon)}
        describeB={describe(b.weapon)}
      />
      <Items title="Arcanes" items={arcanes} a={x} b={y} describe={describe(a.weapon)} />
    </div>
  );
}
