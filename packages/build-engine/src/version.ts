/**
 * Version of the calculation rules. Saved builds record it so results can be
 * reproduced and old builds flagged when the rules change.
 *
 * 0.1.0: capacity, polarity, Forma, slot validation (Milestone C).
 * 0.2.0: ability, survivability and sprint stats from mod effect text (Milestone D).
 * 0.3.0: arcanes and Archon Shards, flat bonuses.
 */
export const CALCULATION_VERSION = "0.3.0";

/**
 * Version of the weapon calculation rules, separate so weapon changes don't flag
 * Warframe builds.
 *
 * 0.1.0: weapon slots, capacity, arsenal stats and damage numbers without enemies (V0.6).
 * 0.2.0: melee heavy attacks, slams, follow-through and the combo multiplier; Blood Rush and
 *        Weeping Wounds now count.
 * 0.3.0: arch-guns (also as heavy weapons) and arch-melee.
 * 0.4.0: Kitguns and Zaws built from parts, gilding, and their own arcane slot.
 */
export const WEAPON_CALCULATION_VERSION = "0.4.0";

/** Version of the companion calculation rules. 0.1.0: sentinels and beasts (V0.6). */
export const COMPANION_CALCULATION_VERSION = "0.2.0";

/** Version of the Archwing calculation rules. 0.1.0: Archwings (V0.6 step 13). */
export const ARCHWING_CALCULATION_VERSION = "0.1.0";

/** Version of the Necramech calculation rules. 0.1.0: Necramechs (V0.6 step 14). */
export const NECRAMECH_CALCULATION_VERSION = "0.1.0";

/** K-Drive builds (V0.6 step 16): mod slots, capacity and movement stats. */
export const KDRIVE_CALCULATION_VERSION = "0.1.0";

/** Amp builds (V0.6 step 17): parts, energy, damage numbers and Amp arcanes. */
export const AMP_CALCULATION_VERSION = "0.1.0";

/** Railjack builds (V0.6 step 18): the Plexus, components, stats and armament damage. */
export const RAILJACK_CALCULATION_VERSION = "0.1.0";
