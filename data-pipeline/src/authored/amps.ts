/**
 * Amp part stats. The source lists the parts (Misc.json, type "Amp") but no stats, so these are
 * written by hand from the Warframe Wiki, read 2026-12-22:
 *
 * - Module:Weapons/data/modular rev 2821326: each prism's and scaffold's fire mode (trigger,
 *   fire rate, energy per shot, charge time, burst count) and attacks (damage, multishot,
 *   critical and status chance, range). The Mote Amp's entry is the Mote Prism's.
 * - https://wiki.warframe.com/w/Amp rev 2827463: each brace's bonus, and every Amp's base
 *   energy: 100, recharging at 30 a second after 2 seconds (shared AMP_BASE_ENERGY).
 * - Brace pages: Clapkra rev 2618540, Juttni rev 2608387, Lohrin rev 2608392, Anspatha
 *   rev 2680827 (+50% recharge rate, 30 to 45 a second; its recharge delay text is wrong),
 *   Suo rev 2608398, Plaga rev 2655176, Certus rev 2779470.
 * - https://wiki.warframe.com/w/Mote_Amp rev 2798752: no second fire despite its scaffold, and no
 *   brace bonus.
 */
import type { AmpAttack, AmpBraceBonus, AmpFire } from "@cephalon-forge/shared";

type Attack = Omit<AmpAttack, "multishot" | "range"> & { multishot?: number; range?: number };

const fire = (
  trigger: string,
  fireRate: number,
  energyCost: number,
  attacks: Attack[],
  extra: { chargeTime?: number; burstCount?: number } = {},
): AmpFire => ({
  trigger,
  fireRate,
  energyCost,
  chargeTime: extra.chargeTime ?? null,
  burstCount: extra.burstCount ?? null,
  attacks: attacks.map((a) => ({ ...a, multishot: a.multishot ?? 1, range: a.range ?? null })),
});

const hit = (
  name: string,
  damage: AmpAttack["damage"],
  criticalChance: number,
  criticalMultiplier: number,
  statusChance: number,
  shotType: string,
  extra: { range?: number; multishot?: number } = {},
): Attack => ({
  name,
  damage,
  criticalChance,
  criticalMultiplier,
  statusChance,
  shotType,
  ...extra,
});

/** Prisms (first fire) and scaffolds (second fire), by part name. */
export const AMP_FIRE: Record<string, AmpFire | null> = {
  "Raplak Prism": fire("Semi-Auto", 2, 10, [
    hit("Beam", { void: 3000 }, 0.38, 2.6, 0.1, "Hit-Scan", { range: 300 }),
  ]),
  "Shwaak Prism": fire("Semi-Auto", 1.33, 10, [
    hit("Shot", { void: 3500 }, 0.1, 1.6, 0.2, "Projectile", { range: 32 }),
  ]),
  "Granmu Prism": fire(
    "Burst",
    1,
    5,
    [
      hit("Direct hit", { void: 1000 }, 0.26, 2, 0.12, "Projectile"),
      hit("Explosion", { void: 1400 }, 0.26, 2, 0.12, "AoE", { range: 3.5 }),
    ],
    { burstCount: 3 },
  ),
  "Rahn Prism": fire("Auto", 5.67, 3, [hit("Shot", { void: 1000 }, 0.3, 2, 0.04, "Projectile")]),
  "Cantic Prism": fire(
    "Burst",
    2.67,
    3,
    [hit("Beam", { void: 1460 }, 0.34, 2.2, 0.1, "Hit-Scan", { range: 100 })],
    { burstCount: 3 },
  ),
  "Lega Prism": fire("Held", 7.5, 0.8, [
    hit("Beam", { void: 600 }, 0.08, 1.6, 0.34, "Hit-Scan", { range: 28 }),
  ]),
  "Klamora Prism": fire("Held", 12, 2.5, [
    hit("Beam", { void: 600 }, 0.38, 2.4, 0.1, "Hit-Scan", { range: 14 }),
  ]),
  "Mote Prism": fire("Held", 12, 3.5, [
    hit("Beam", { void: 240 }, 0.2, 1.5, 0, "Hit-Scan", { range: 30 }),
  ]),

  "Pencha Scaffold": fire(
    "Charge",
    2,
    10,
    [hit("Beam", { void: 9000 }, 0.14, 1.6, 0.18, "Hit-Scan", { range: 40 })],
    { chargeTime: 0.8 },
  ),
  "Shraksun Scaffold": fire("Semi-Auto", 1.33, 10, [
    hit("Direct hit", { void: 3000 }, 0.2, 2, 0.2, "Projectile", { range: 9 }),
    hit("Explosion", { void: 4500 }, 0.2, 2, 0.3, "AoE", { range: 5 }),
  ]),
  "Klebrik Scaffold": fire("Held", 12, 3, [
    hit("Beam", { void: 320 }, 0.16, 1.6, 0.14, "Hit-Scan", { range: 25 }),
  ]),
  "Phahd Scaffold": fire("Semi-Auto", 1.67, 20, [
    hit("Direct hit", { void: 3000 }, 0.34, 2.6, 0.12, "Projectile", { range: 300 }),
    hit("Explosion", { void: 1100 }, 0.34, 2.6, 0.12, "AoE", { range: 5 }),
  ]),
  "Exard Scaffold": fire(
    "Burst",
    1,
    20,
    [
      hit("Direct hit", { impact: 200 }, 0.17, 1.9, 0.33, "Projectile"),
      hit("Explosion", { void: 2600 }, 0.17, 1.9, 0.33, "AoE", { range: 2.5 }),
    ],
    { burstCount: 3 },
  ),
  "Dissic Scaffold": fire("Semi-Auto", 1, 50, [
    hit("Direct hit", { impact: 15 }, 0.03, 1.5, 0.37, "Projectile"),
    hit("Explosion", { void: 6600 }, 0.03, 1.5, 0.37, "AoE", { range: 7 }),
    hit("Fragments", { void: 300 }, 0.1, 2, 0.37, "AoE", { multishot: 9 }),
  ]),
  "Propa Scaffold": fire("Semi-Auto", 2, 40, [
    hit("Explosion", { void: 9000 }, 0.3, 2, 0, "AoE", { range: 14 }),
  ]),
  "Mote Scaffold": null,
};

const bonus = (b: Partial<AmpBraceBonus>): AmpBraceBonus => ({
  energy: 0,
  rechargeDelay: 0,
  rechargeRate: 0,
  criticalChance: 0,
  statusChance: 0,
  ...b,
});

/** Braces, by part name. */
export const AMP_BRACE_BONUS: Record<string, AmpBraceBonus> = {
  "Clapkra Brace": bonus({ energy: 40 }),
  "Juttni Brace": bonus({ rechargeDelay: -1 }),
  "Lohrin Brace": bonus({ criticalChance: 0.12, statusChance: 0.12 }),
  "Anspatha Brace": bonus({ energy: 20, rechargeRate: 15 }),
  "Suo Brace": bonus({ energy: 100, rechargeDelay: 2 }),
  "Plaga Brace": bonus({ energy: -20, rechargeDelay: -1.5 }),
  "Certus Brace": bonus({ criticalChance: 0.2 }),
  "Mote Brace": bonus({}),
};

/** A short line on each brace, since the source has no descriptions for Amp parts. */
export const AMP_BRACE_TEXT: Record<string, string> = {
  "Clapkra Brace": "+40 Amp energy.",
  "Juttni Brace": "Amp energy starts recharging 1 second sooner.",
  "Lohrin Brace": "+12% critical chance and +12% status chance.",
  "Anspatha Brace": "+20 Amp energy, and it recharges 15 a second faster.",
  "Suo Brace": "+100 Amp energy, but it starts recharging 2 seconds later.",
  "Plaga Brace": "Amp energy starts recharging 1.5 seconds sooner, but −20 Amp energy.",
  "Certus Brace": "+20% critical chance.",
  "Mote Brace": "No bonus.",
};
