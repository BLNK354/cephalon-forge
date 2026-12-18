"use client";

import { STANDARD_POLARITIES, UMBRA, UNIVERSAL } from "@cephalon-forge/build-engine";
import { PolarityGlyph } from "@/components/game/PolarityGlyph";
import { polarityLabel, RELATION_TEXT, slotLabel } from "@/components/builder/labels";
import { EmptyHint, RankControl, RemoveButton } from "@/components/builder/PanelParts";
import { rivenClass } from "@cephalon-forge/build-engine";
import { RIVEN_MOD_ID } from "@cephalon-forge/shared";
import { rivenLines, rivenName } from "./RivenEditor";
import { useWeaponCalculation, useWeaponCatalog, useWeaponEditor } from "./WeaponEditorContext";

/** The Riven in the selected slot: its traits, cost and buttons to edit or take it off. */
function RivenSlotDetails({ slotId }: { slotId: string }) {
  const weapon = useWeaponEditor((s) => s.weapon);
  const riven = useWeaponEditor((s) => s.configuration.riven);
  const openRivenEditor = useWeaponEditor((s) => s.openRivenEditor);
  const remove = useWeaponEditor((s) => s.remove);
  const slot = useWeaponCalculation().slots.find((s) => s.slotId === slotId);
  if (!riven || !slot) return null;
  return (
    <div className="space-y-3">
      <p className="font-medium text-violet-100">{rivenName(weapon)}</p>
      {slot.relation && (
        <p className="text-xs text-slate-400">
          Costs {slot.drain} capacity · {RELATION_TEXT[slot.relation]} · rank {riven.rank}
        </p>
      )}
      <ul className="space-y-1 text-sm text-slate-300">
        {rivenLines(riven, rivenClass(weapon)).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => openRivenEditor(true)}
          className="min-h-9 rounded-md border border-violet-300/60 px-3 text-sm text-violet-100 hover:bg-violet-300/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          Edit Riven
        </button>
        <RemoveButton onClick={() => remove(slotId)}>Take the Riven off</RemoveButton>
      </div>
    </div>
  );
}

/** Forma for the selected slot: pick a polarity, or go back to the weapon's own. */
function PolarityChoice({ slotId }: { slotId: string }) {
  const result = useWeaponCalculation();
  const weapon = useWeaponEditor((s) => s.weapon);
  const changePolarity = useWeaponEditor((s) => s.changePolarity);
  const slot = result.slots.find((s) => s.slotId === slotId);
  if (!slot) return null;
  // Umbra Forma goes on normal slots of secondary and melee weapons only.
  const umbra = slot.kind === "normal" && weapon.slot !== "primary";
  const choices = [...STANDARD_POLARITIES, UNIVERSAL, ...(umbra ? [UMBRA] : [])];
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-300">Polarity (Forma)</legend>
      <div className="mt-2 grid grid-cols-5 gap-1">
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
  );
}

/** The selected slot: its problems, what's in it, rank, effects and polarity. */
export function WeaponSlotPanel() {
  const slotId = useWeaponEditor((s) => s.selectedSlotId);
  const changeRank = useWeaponEditor((s) => s.changeRank);
  const remove = useWeaponEditor((s) => s.remove);
  const equipArcane = useWeaponEditor((s) => s.equipArcane);
  const result = useWeaponCalculation();
  const { modById, arcaneById } = useWeaponCatalog();
  const slotErrors = result.errors.filter((e) => e.slotId === slotId);
  const modSlot = result.slots.find((s) => s.slotId === slotId);
  const arcaneSlot = result.arcanes.find((s) => s.slotId === slotId);
  const mod = modSlot?.modId ? modById.get(modSlot.modId) : undefined;
  const arcane = arcaneSlot?.arcaneId ? arcaneById.get(arcaneSlot.arcaneId) : undefined;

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
      {modSlot?.modId === RIVEN_MOD_ID ? (
        <RivenSlotDetails slotId={slotId} />
      ) : (
        modSlot &&
        (mod ? (
          <div className="space-y-3">
            <p className="font-medium text-slate-100">{mod.name}</p>
            {modSlot.relation && (
              <p className="text-xs text-slate-400">
                {modSlot.drain < 0
                  ? `Adds ${-modSlot.drain} capacity`
                  : `Costs ${modSlot.drain} capacity`}{" "}
                · {RELATION_TEXT[modSlot.relation]}
              </p>
            )}
            {mod.maxRank > 0 && (
              <RankControl
                rank={modSlot.rank}
                maxRank={mod.maxRank}
                onChange={(r) => changeRank(slotId, r)}
              />
            )}
            <ul className="space-y-1 text-sm text-slate-300">
              {(mod.rankDescriptions?.[modSlot.rank] ?? []).map((line) => (
                <li key={line} className="whitespace-pre-line">
                  {line}
                </li>
              ))}
            </ul>
            <RemoveButton onClick={() => remove(slotId)}>Remove {mod.name}</RemoveButton>
          </div>
        ) : (
          <EmptyHint>
            Pick a {modSlot.kind === "stance" ? "stance" : "mod"} from the collection, or drag one
            here.
          </EmptyHint>
        ))
      )}
      {arcaneSlot &&
        (arcane ? (
          <div className="space-y-3">
            <p className="font-medium text-slate-100">{arcane.name}</p>
            {arcane.maxRank > 0 && (
              <RankControl
                rank={arcaneSlot.rank}
                maxRank={arcane.maxRank}
                onChange={(r) => equipArcane(slotId, arcane.id, r)}
              />
            )}
            <ul className="space-y-1 text-sm text-slate-300">
              {(arcane.rankDescriptions[arcaneSlot.rank] ?? []).map((line) => (
                <li key={line} className="whitespace-pre-line">
                  {line}
                </li>
              ))}
            </ul>
            <RemoveButton onClick={() => equipArcane(slotId, null)}>
              Remove {arcane.name}
            </RemoveButton>
          </div>
        ) : (
          <EmptyHint>Pick an arcane from the collection, or drag one here.</EmptyHint>
        ))}
      {modSlot && <PolarityChoice slotId={slotId} />}
    </section>
  );
}
