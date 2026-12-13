# Data sources

## WFCD warframe-items (catalog)

|                  |                                                                            |
| ---------------- | -------------------------------------------------------------------------- |
| Repository       | https://github.com/WFCD/warframe-items                                     |
| Licence          | MIT (the collection and code). Game data itself © Digital Extremes Ltd.    |
| Reviewed         | 2026-12-13                                                                 |
| Version in use   | `v1.1276.58` (data release `v2`), game update 45.0.2 as reported by source |
| Files used       | `Warframes.json`, `Mods.json`, `Arcanes.json` in `data/json/`              |
| How it's fetched | Raw files at the pinned git tag; SHA-256 recorded in each release manifest |
| Attribution      | Shown on every catalog page and stored in each manifest                    |

**Why this source:** actively maintained (updated on every game release), built from Digital
Extremes' own public export data, MIT licensed, and widely used by Warframe community tools.

**What it doesn't give us:**

- Machine-readable mod effects. `levelStats` is display text ("+30% Ability Strength"). Effects
  must be authored and verified separately before the engine calculates with them.
- Drain per rank. Only `baseDrain` is provided; the per-rank rule is a game mechanic we implement
  and test ourselves.
- Which slot each pre-installed polarity sits on.
- Archon Shards (not a source category); see below.

**Known quirks (kept as-is, flagged in the import report):**

- `isAugment` is `true` on every Warframe mod, including generic ones like Intensify. Not used.
- Polarity values `aura` and `universal` appear; their exact in-game meaning is unverified.
- Jade lists two aura polarities; Excalibur, Nekros, Nekros Prime, Sevagoth and Sevagoth Prime
  list none.
- Helminth, Necramechs and a duplicate "Orion & Sirius" entry are stored as Warframes; the
  pipeline excludes them by `productCategory`.
- Some "Warframe Mod" records target Parazon, Melee or Shade and can't be mapped to a Warframe.

- Seven arcanes (e.g. Arcane Liquid) have no equipment type and aren't on the wiki. They're treated
  as unreleased and excluded, as are four hidden Arcane Steadfast helper records.
- Some texts contain a literal `\n`; the pipeline turns it into a line break.

## Archon Shards (authored)

`data-pipeline/src/authored/shards.ts` is written by hand from the
[Warframe Wiki](https://wiki.warframe.com/w/Archon_Shard) and cross-checked against
[WFCD/warframe-worldstate-data](https://github.com/WFCD/warframe-worldstate-data) v3.21.2 (MIT).
All 54 effects exist in both. They disagree twice, and we follow the wiki:

- **Azure Health:** the WFCD file says "+150%"; the wiki says a flat +150.
- **Topaz Health on Blast kill:** the WFCD file gives the regular shard the Tauforged values
  (2 per kill, max 450); the wiki says 1 per kill, max 300.

Recheck this file by hand when a game update changes shards; the importer can't detect it.

## Images

Not used. Warframe artwork belongs to Digital Extremes. WFCD's image CDN redistributes it, but that
doesn't grant us a licence. Revisit before adding any game imagery.
