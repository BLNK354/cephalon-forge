"use client";

import {
  MODULAR_WEAPON_PARTS,
  type KitgunMagazineTier,
  type Weapon,
  type WeaponPart,
  type WeaponPartKind,
} from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { useWeaponCatalog, useWeaponEditor } from "./WeaponEditorContext";

const PART_LABEL: Record<WeaponPartKind, string> = {
  grip: "Grip",
  loader: "Loader",
  link: "Link",
};

const TIER_LABEL: Record<KitgunMagazineTier, string> = {
  lowest: "lowest",
  low: "low",
  med: "medium",
  high: "high",
  highest: "highest",
  "super-highest": "super high",
  "mega-highest": "mega high",
  "giga-highest": "giga high",
};

const signed = (n: number, digits = 0) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(digits)}`;
const percent = (n: number) => `${signed(n * 100)}%`;
const sum = (damage: Record<string, number | undefined>) =>
  Object.values(damage).reduce<number>((a, b) => a + (b ?? 0), 0);

/** "208 damage · 2.5 fire rate", "+3% crit, +3% status · medium magazine (9) · 1.5 s reload". */
export function partSummary(part: WeaponPart, weapon: Weapon): string {
  const m = weapon.modular;
  if (!m) return "";
  const chances = (p: WeaponPart) =>
    [
      p.criticalChance ? `${percent(p.criticalChance)} crit` : "",
      p.criticalMultiplier ? `${signed(p.criticalMultiplier, 1)}x crit damage` : "",
      p.statusChance ? `${percent(p.statusChance)} status` : "",
    ].filter(Boolean);
  if (m.kind === "kitgun") {
    if (part.part === "grip") {
      const damage = m.damageByGrip[part.id];
      const range = m.rangeByGrip?.[part.id];
      return [
        damage ? `${Math.round(sum(damage) * 10) / 10} damage` : "",
        `${m.fireRateByGrip[part.id]} fire rate`,
        range ? `${range} m range` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    const tier = part.magazineTier;
    return [
      ...chances(part),
      tier ? `${TIER_LABEL[tier]} magazine (${m.magazineByTier[tier]})` : "",
      part.reloadTime ? `${part.reloadTime} s reload` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return [
    part.damage ? `${signed(part.damage)} damage` : "no extra damage",
    part.part === "grip" ? `${part.speed} speed` : `${signed(part.speed, 3)} speed`,
    ...chances(part),
  ].join(" · ");
}

/** A Kitgun's or Zaw's parts, and whether it's gilded. */
export function WeaponPartsPanel() {
  const weapon = useWeaponEditor((s) => s.weapon);
  const chosen = useWeaponEditor((s) => s.configuration.weaponParts);
  const choosePart = useWeaponEditor((s) => s.choosePart);
  const toggleGilded = useWeaponEditor((s) => s.toggleGilded);
  const { parts } = useWeaponCatalog();
  const m = weapon.modular;
  if (!m || !chosen) return null;
  const kindName = m.kind === "kitgun" ? "Kitgun" : "Zaw";
  return (
    <section aria-labelledby="parts-heading" className="hud p-4">
      <h2 id="parts-heading" className="hud-title">
        Parts
      </h2>
      <p className="mt-2 text-xs text-slate-400">
        {m.kind === "kitgun"
          ? `${weapon.familyName} Chamber. The grip sets damage and fire rate; the loader adds crit and status chance and sets the magazine and reload.`
          : `${weapon.familyName} Strike, ${m.hands}. The grip and link add damage and speed; the link can add crit or status chance.`}
      </p>
      <label className="mt-3 flex min-h-9 items-center gap-2 text-sm text-slate-200">
        <input
          type="checkbox"
          checked={chosen.gilded}
          onChange={(e) => toggleGilded(e.target.checked)}
          className="h-4 w-4 accent-cyan-400"
        />
        Gilded
      </label>
      <p className="text-xs text-slate-500">
        Gilding allows Forma and a {kindName} arcane in its own slot.
      </p>
      <div className="mt-3 space-y-3">
        {MODULAR_WEAPON_PARTS[m.kind].map((kind) => {
          const options = parts.filter((p) => p.part === kind);
          const part = options.find((p) => p.id === chosen[kind]);
          return (
            <div key={kind} className="flex gap-3">
              <GameArt
                folder="weapon-parts"
                id={part?.id ?? ""}
                className="h-12 w-12 shrink-0 object-contain"
                fallback={<span className="h-12 w-12 shrink-0" />}
              />
              <div className="min-w-0 flex-1">
                <label className="block text-xs text-slate-400" htmlFor={`part-${kind}`}>
                  {PART_LABEL[kind]}
                </label>
                <select
                  id={`part-${kind}`}
                  value={chosen[kind] ?? ""}
                  onChange={(e) => choosePart(kind, e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  {!part && <option value="">Choose…</option>}
                  {options.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {part && <p className="mt-1 text-xs text-slate-400">{partSummary(part, weapon)}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
