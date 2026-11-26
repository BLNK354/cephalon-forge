# Game-data import report: v1

- **Source:** wfcd-warframe-items v1.1276.51
- **Game version (as reported by source):** 44.1.4
- **Licence:** MIT (WFCD/warframe-items). Game data © Digital Extremes Ltd.
- **Built:** 2026-11-26T11:34:24.506Z
- **Result:** 0 errors, 14 warnings, 2 notes

## Counts

| File      | Records |
| --------- | ------- |
| warframes | 119     |
| abilities | 268     |
| mods      | 457     |

Mods by source variant: standard 325, other 22, pvp 46, beginner 25, expert 26, intermediate 13

## Excluded source records

- **Bonewidow**: productCategory is MechSuits (type Necramech), not a playable Warframe
- **Helminth**: productCategory is missing (type Warframe), not a playable Warframe
- **Orion & Sirius**: productCategory is SpecialItems (type Warframe), not a playable Warframe
- **Voidrig**: productCategory is MechSuits (type Necramech), not a playable Warframe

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
- `UNRELIABLE_FLAG` isAugment is true on all 457 Warframe mods (including generic ones like Intensify); not used

## Notes (2)

- `UNVERIFIED_POLARITY` Source polarity "aura" used 6×; its in-game meaning must be verified before capacity rules use it
- `UNVERIFIED_POLARITY` Source polarity "universal" used 2×; its in-game meaning must be verified before capacity rules use it

## Changes since (no previous release)

- **warframes:** +119 added, -0 removed, ~0 changed
- **abilities:** +268 added, -0 removed, ~0 changed
- **mods:** +457 added, -0 removed, ~0 changed

## Not in this release

- Machine-readable mod effects and drain-per-rank rules (authored and verified in Milestones C/D).
- Arcanes and Archon Shards (source coverage for Warframe arcanes is partial; shards aren't a source category).
- Images (Digital Extremes artwork; licensing not cleared).
