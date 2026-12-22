/**
 * The Railjack and its components. The source has the turrets (Railjack.json) and Plexus mods,
 * but not the Railjack's own stats or what its components roll, so these are written by hand
 * from the Warframe Wiki, read 2026-12-22:
 *
 * - https://wiki.warframe.com/w/Railjack/Main rev 2827316: 1050 hull, 650 armor, 1000 shields
 *   recharging 5% a second after 5 s, 150 m/s, 200 Forge capacity (the Mk 0 parts below).
 * - https://wiki.warframe.com/w/Engines rev 2786980: speed = (150 + engine speed) × (1 + Conic
 *   Nozzle) and boost = (1.25 + engine boost) × (1 + Ion Burn).
 * - The tier tables of https://wiki.warframe.com/w/Shield_Array rev 2825987, Engines (above),
 *   https://wiki.warframe.com/w/Plating rev 2790258 and https://wiki.warframe.com/w/Reactor
 *   rev 2825978, summed up on https://wiki.warframe.com/w/Railjack/Components rev 2827317.
 * - https://wiki.warframe.com/w/Plexus rev 2827319: the Plexus comes with Vazarin, Madurai and
 *   Naramon polarities (the page doesn't say on which slots).
 * - https://wiki.warframe.com/w/Plexus_Mods rev 2790133: which Battle and Tactical mods are
 *   Defensive, Offensive and Super (PLEXUS_ABILITY_TYPES).
 */
import type {
  PlexusAbilityType,
  Railjack,
  RailjackComponent,
  RailjackComponentKind,
  RailjackHouse,
} from "@cephalon-forge/shared";

export const RAILJACK_WIKI = "https://wiki.warframe.com/w/Railjack";

export const RAILJACK: Omit<Railjack, "source"> = {
  id: "railjack",
  name: "Railjack",
  description:
    "The Tenno's Sigma Series interceptor. Its components set its hull, armor, shields, speed and Battle ability stats; the Plexus holds your Railjack mods.",
  baseStats: { shieldRechargeDelay: 5, speed: 150, boostMultiplier: 1.25, forgeCapacity: 200 },
  plexusPolarities: ["vazarin", "madurai", "naramon"],
  wikiUrl: RAILJACK_WIKI,
};

type Range = [number, number];
type Stats = Record<string, Range>;
/** One row per Mk: Sigma's fixed values, then each house's range (null: no such component). */
type Tier = { sigma: Stats; lavan: Stats | null; vidar: Stats | null; zetki: Stats | null };

const fixed = (values: Record<string, number>): Stats =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [v, v]]));

const shield = (capacity: Range, recharge: Range, delay: Range): Stats => ({
  shieldCapacity: capacity,
  shieldRecharge: recharge,
  shieldRechargeDelayReduction: delay,
});
const engine = (speed: Range, boost: Range): Stats => ({ engineSpeed: speed, engineBoost: boost });
const plating = (hull: Range, armor: Range): Stats => ({ hull, armor });
const reactor = (strength: Range, duration: Range, range: Range): Stats => ({
  abilityStrength: strength,
  abilityDuration: duration,
  abilityRange: range,
});

const NONE: Range = [0, 0];

/** Index = Mk (0 = the Railjack's own). */
const TIERS: Record<RailjackComponentKind, Tier[]> = {
  shieldArray: [
    {
      sigma: fixed({ shieldCapacity: 1000, shieldRecharge: 0.05, shieldRechargeDelayReduction: 0 }),
      lavan: null,
      vidar: null,
      zetki: null,
    },
    {
      sigma: fixed({ shieldCapacity: 1200, shieldRecharge: 0.05, shieldRechargeDelayReduction: 0 }),
      lavan: shield([1100, 1400], [0.05, 0.05], NONE),
      vidar: shield([1100, 1300], [0.05, 0.05], NONE),
      zetki: shield([1050, 1200], [0.05, 0.05], NONE),
    },
    {
      sigma: fixed({
        shieldCapacity: 1350,
        shieldRecharge: 0.05,
        shieldRechargeDelayReduction: 0.5,
      }),
      lavan: shield([1200, 1700], [0.05, 0.05], [0.2, 1]),
      vidar: shield([1100, 1500], [0.05, 0.05], [0.5, 1.5]),
      zetki: shield([1050, 1350], [0.05, 0.05], [0.5, 2]),
    },
    {
      sigma: fixed({ shieldCapacity: 1500, shieldRecharge: 0.07, shieldRechargeDelayReduction: 1 }),
      lavan: shield([1400, 2000], [0.15, 0.3], [0.3, 3]),
      vidar: shield([1200, 1750], [0.15, 0.3], [0.7, 3.5]),
      zetki: shield([1050, 1500], [0.1, 0.12], [1, 4]),
    },
  ],
  engines: [
    { sigma: fixed({ engineSpeed: 0, engineBoost: 0 }), lavan: null, vidar: null, zetki: null },
    {
      sigma: fixed({ engineSpeed: 10, engineBoost: 0 }),
      lavan: engine([5, 10], NONE),
      vidar: engine([10, 30], NONE),
      zetki: engine([10, 20], NONE),
    },
    {
      sigma: fixed({ engineSpeed: 20, engineBoost: 0.1 }),
      lavan: engine([5, 20], [0.2, 0.4]),
      vidar: engine([20, 40], [0.05, 0.1]),
      zetki: engine([10, 30], [0.1, 0.2]),
    },
    {
      sigma: fixed({ engineSpeed: 30, engineBoost: 0.2 }),
      lavan: engine([10, 30], [0.3, 0.6]),
      vidar: engine([30, 60], [0.05, 0.2]),
      zetki: engine([20, 40], [0.1, 0.3]),
    },
  ],
  plating: [
    { sigma: fixed({ hull: 1050, armor: 650 }), lavan: null, vidar: null, zetki: null },
    {
      sigma: fixed({ hull: 1350, armor: 975 }),
      lavan: plating([2200, 4400], [1400, 2100]),
      vidar: plating([1800, 3600], [1800, 2700]),
      zetki: plating([1900, 3800], [1500, 2250]),
    },
    {
      sigma: fixed({ hull: 1750, armor: 1300 }),
      lavan: plating([3350, 5025], [1775, 2367]),
      vidar: plating([2550, 3825], [2375, 3167]),
      zetki: plating([2750, 4125], [1925, 2567]),
    },
    {
      sigma: fixed({ hull: 2450, armor: 1625 }),
      lavan: plating([4500, 6000], [2150, 2688]),
      vidar: plating([3300, 4400], [2950, 3688]),
      zetki: plating([3600, 4800], [2350, 2938]),
    },
  ],
  reactor: [
    {
      sigma: fixed({ abilityStrength: 0, abilityDuration: 0, abilityRange: 0 }),
      lavan: null,
      vidar: null,
      zetki: null,
    },
    {
      sigma: fixed({ abilityStrength: 0, abilityDuration: 0.2, abilityRange: 0 }),
      lavan: reactor(NONE, [0.2, 0.4], NONE),
      vidar: reactor(NONE, NONE, [0.2, 0.4]),
      zetki: reactor([0.2, 0.4], NONE, NONE),
    },
    {
      sigma: fixed({ abilityStrength: 0.25, abilityDuration: 0, abilityRange: 0 }),
      lavan: reactor(NONE, [0.5, 0.8], NONE),
      vidar: reactor(NONE, NONE, [0.5, 0.8]),
      zetki: reactor([0.5, 0.8], NONE, NONE),
    },
    {
      sigma: fixed({ abilityStrength: 0.15, abilityDuration: 0.15, abilityRange: 0.15 }),
      lavan: reactor([0.2, 0.4], [0.4, 0.6], NONE),
      vidar: reactor(NONE, [0.2, 0.4], [0.4, 0.6]),
      zetki: reactor([0.4, 0.6], NONE, [0.2, 0.4]),
    },
  ],
};

const KIND_NAME: Record<RailjackComponentKind, string> = {
  shieldArray: "Shield Array",
  engines: "Engines",
  plating: "Plating",
  reactor: "Reactor",
};
const KIND_WIKI: Record<RailjackComponentKind, string> = {
  shieldArray: "https://wiki.warframe.com/w/Shield_Array",
  engines: "https://wiki.warframe.com/w/Engines",
  plating: "https://wiki.warframe.com/w/Plating",
  reactor: "https://wiki.warframe.com/w/Reactor",
};
const MK = ["", " Mk I", " Mk II", " Mk III"];
const HOUSE_NAME: Record<RailjackHouse, string> = {
  sigma: "Sigma",
  lavan: "Lavan",
  vidar: "Vidar",
  zetki: "Zetki",
};

/** Every component kind, Mk and house, with the range each stat rolls in. */
export function railjackComponents(dataset: string): RailjackComponent[] {
  const list: RailjackComponent[] = [];
  for (const kind of Object.keys(TIERS) as RailjackComponentKind[]) {
    TIERS[kind].forEach((tier, mark) => {
      for (const house of ["sigma", "lavan", "vidar", "zetki"] as const) {
        const stats = tier[house];
        if (!stats) continue;
        const name = `${HOUSE_NAME[house]} ${KIND_NAME[kind]}${MK[mark]}`;
        list.push({
          id: `${house}-${KIND_NAME[kind].toLowerCase().replace(" ", "-")}-mk-${mark}`,
          name: mark === 0 ? `Railjack ${KIND_NAME[kind]}` : name,
          kind,
          house,
          mark,
          stats: Object.fromEntries(
            Object.entries(stats).map(([k, [min, max]]) => [k, { min, max }]),
          ),
          wikiUrl: KIND_WIKI[kind],
          source: { dataset, uniqueName: `wiki:${KIND_WIKI[kind]}#${house}-mk-${mark}` },
        });
      }
    });
  }
  return list;
}

/** Battle and Tactical mods by type, from the Plexus Mods page. */
export const PLEXUS_ABILITY_TYPES: Record<string, PlexusAbilityType> = {
  // Battle
  "Blackout Pulse": "defensive",
  Countermeasures: "defensive",
  "Munitions Vortex": "defensive",
  "Particle Ram": "offensive",
  "Shatter Burst": "offensive",
  Tether: "offensive",
  "Phoenix Blaze": "super",
  "Seeker Volley": "super",
  "Void Hole": "super",
  // Tactical
  "Breach Quanta": "defensive",
  "Form Up": "defensive",
  "Squad Renew": "defensive",
  "Intruder Stasis": "defensive",
  "Battle Stations": "offensive",
  "Death Blossom": "offensive",
  "Battle Forge": "super",
  "Fire Suppression": "super",
  "Flow Burn": "super",
  "Void Cloak": "super",
};
