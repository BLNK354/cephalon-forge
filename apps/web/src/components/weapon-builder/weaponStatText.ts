import type { WeaponStatLine } from "@cephalon-forge/build-engine";
import { percent, short } from "@/components/weapons/labels";

export function formatWeaponStat(value: number | null, unit: WeaponStatLine["unit"]): string {
  if (value === null) return "—";
  switch (unit) {
    case "percent":
      return percent(value);
    case "multiplier":
      return `${short(value)}×`;
    case "perSecond":
      return `${short(value)}/s`;
    case "seconds":
      return `${short(value)} s`;
    case "metres":
      return `${short(value)} m`;
    default:
      return short(value);
  }
}
