"use client";

import type { WeaponStatLine } from "@cephalon-forge/build-engine";
import { ChangeMarker } from "@/components/builder/ChangeMarker";
import { formatWeaponStat } from "./weaponStatText";

/** The ▲/▼ marker for a weapon stat. Plain props, so server pages can render the stats panel. */
export function WeaponStatChange(props: { value: number; unit: WeaponStatLine["unit"] }) {
  return (
    <ChangeMarker
      value={props.value}
      lowerIsBetter={props.unit === "seconds"}
      format={(c) => formatWeaponStat(c, props.unit)}
    />
  );
}
