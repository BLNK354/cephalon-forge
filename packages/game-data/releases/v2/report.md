# Game-data import report: v2

- **Source:** wfcd-warframe-items v1.1276.58
- **Game version (as reported by source):** 45.0.2
- **Licence:** MIT (WFCD/warframe-items). Game data © Digital Extremes Ltd.
- **Built:** 2026-12-13T08:15:57.188Z
- **Result:** 0 errors, 14 warnings, 2 notes

## Counts

| File | Records |
| --- | --- |
| warframes | 121 |
| abilities | 272 |
| mods | 465 |
| arcanes | 71 |
| shards | 12 |

Mods by source variant: standard 333, other 22, pvp 46, beginner 25, expert 26, intermediate 13

## Excluded source records

- **Bonewidow**: productCategory is MechSuits (type Necramech), not a playable Warframe
- **Helminth**: productCategory is missing (type Warframe), not a playable Warframe
- **Orion & Sirius**: productCategory is SpecialItems (type Warframe), not a playable Warframe
- **Voidrig**: productCategory is MechSuits (type Necramech), not a playable Warframe
- **Arcane Defense**: arcane with no equipment type (unreleased)
- **Arcane Detoxifier**: arcane with no equipment type (unreleased)
- **Arcane Liquid**: arcane with no equipment type (unreleased)
- **Arcane Protection**: arcane with no equipment type (unreleased)
- **Arcane Shield**: arcane with no equipment type (unreleased)
- **Arcane Steadfast**: hidden arcane helper (/Lotus/Upgrades/CosmeticEnhancers/Utility/NoCostCastChanceAbility1Listener)
- **Arcane Steadfast**: hidden arcane helper (/Lotus/Upgrades/CosmeticEnhancers/Utility/NoCostCastChanceAbility2Listener)
- **Arcane Steadfast**: hidden arcane helper (/Lotus/Upgrades/CosmeticEnhancers/Utility/NoCostCastChanceAbility3Listener)
- **Arcane Steadfast**: hidden arcane helper (/Lotus/Upgrades/CosmeticEnhancers/Utility/NoCostCastChanceAbility4Listener)
- **Arcane Survival**: arcane with no equipment type (unreleased)
- **Arcane Temperance**: arcane with no equipment type (unreleased)

## Errors (0)

None.

## Warnings (14)

- `NO_AURA_POLARITY` Excalibur: source lists no aura polarity
- `MULTIPLE_AURA_POLARITIES` Jade: source lists 2 aura polarities (aura, vazarin); meaning unverified
- `NO_AURA_POLARITY` Nekros: source lists no aura polarity
- `NO_AURA_POLARITY` Nekros Prime: source lists no aura polarity
- `NO_AURA_POLARITY` Sevagoth: source lists no aura polarity
- `NO_AURA_POLARITY` Sevagoth Prime: source lists no aura polarity
- `UNRESOLVED_MOD_TARGET` Mod Ambush (ambush): compat target "Shade" is not a catalog Warframe
- `UNRESOLVED_MOD_TARGET` Mod Intruder (intruder): compat target "Parazon" is not a catalog Warframe
- `UNRESOLVED_MOD_TARGET` Mod Intruder (intruder-beginner): compat target "Parazon" is not a catalog Warframe
- `UNRESOLVED_MOD_TARGET` Mod Parry (parry): compat target "Melee" is not a catalog Warframe
- `UNRESOLVED_MOD_TARGET` Mod Parry (parry-beginner): compat target "Melee" is not a catalog Warframe
- `UNRESOLVED_MOD_TARGET` Mod Parry (parry-expert): compat target "Melee" is not a catalog Warframe
- `UNRESOLVED_MOD_TARGET` Mod Parry (parry-intermediate): compat target "Melee" is not a catalog Warframe
- `UNRELIABLE_FLAG` isAugment is true on all 465 Warframe mods (including generic ones like Intensify); not used

## Notes (2)

- `UNVERIFIED_POLARITY` Source polarity "aura" used 7×; its in-game meaning must be verified before capacity rules use it
- `UNVERIFIED_POLARITY` Source polarity "universal" used 2×; its in-game meaning must be verified before capacity rules use it

## Changes since v1

- **warframes:** +2 added, -0 removed, ~1 changed
  - changed: lavos-prime
- **abilities:** +4 added, -0 removed, ~1 changed
  - changed: wrathful-advance
- **mods:** +8 added, -0 removed, ~21 changed
  - changed: adaptation, adaptation-other, combat-discipline, endless-lullaby, final-act, hallowed-eruption, holster-amp, infernum, magnetized-discharge, melee-guidance, piercing-navigator, power-donation, prismatic-companion, rising-storm, rolling-guard, synth-reflex, tactical-retreat, titanic-rumbler, vigorous-swap, volatile-recompense, wrath-of-ukko
- **arcanes:** +71 added, -0 removed, ~0 changed
- **shards:** +12 added, -0 removed, ~0 changed

## Not in this release

- Machine-readable mod effects and drain-per-rank rules (authored and verified in Milestones C/D).
- Weapon, Operator and Amp arcanes (the builder only covers Warframes).
- Images (Digital Extremes artwork; licensing not cleared).
