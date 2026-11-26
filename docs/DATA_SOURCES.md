# Data sources

## WFCD warframe-items (catalog)

|                  |                                                                            |
| ---------------- | -------------------------------------------------------------------------- |
| Repository       | https://github.com/WFCD/warframe-items                                     |
| Licence          | MIT (the collection and code). Game data itself © Digital Extremes Ltd.    |
| Reviewed         | 2026-11-26                                                                 |
| Version in use   | `v1.1276.51` (data release `v1`), game update 44.1.4 as reported by source |
| Files used       | `data/json/Warframes.json`, `data/json/Mods.json`                          |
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
- Archon Shards (not a source category) and complete Warframe arcane coverage.

**Known quirks (kept as-is, flagged in the import report):**

- `isAugment` is `true` on every Warframe mod, including generic ones like Intensify. Not used.
- Polarity values `aura` and `universal` appear; their exact in-game meaning is unverified.
- Jade lists two aura polarities; Excalibur, Nekros, Nekros Prime, Sevagoth and Sevagoth Prime
  list none.
- Helminth, Necramechs and a duplicate "Orion & Sirius" entry are stored as Warframes; the
  pipeline excludes them by `productCategory`.
- Some "Warframe Mod" records target Parazon, Melee or Shade and can't be mapped to a Warframe.

## Images

Not used. Warframe artwork belongs to Digital Extremes. WFCD's image CDN redistributes it, but that
doesn't grant us a licence. Revisit before adding any game imagery.
