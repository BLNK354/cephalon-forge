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

Frame portraits, mod art, arcane, shard, Forma and Reactor icons come from the `data/img` folder of
the same pinned warframe-items tag. `pnpm data:images` downloads, shrinks and saves them in
`apps/web/public/game`, named by our own ids. Run it again after publishing a data release.

**The art belongs to Digital Extremes**; the MIT licence covers WFCD's collection, not the art.
Digital Extremes' [content policy](https://www.warframe.com/en/contentpolicy) (dated 2020-07-16,
read 2026-12-13) says fan use of Warframe assets must be non-commercial. It mentions fan sites, but
doesn't say outright whether a site may show official art. So:

- Never charge for access, or for features that rely on the art.
- Never use the Warframe or Digital Extremes logos, or other fans' art.
- Keep the "unofficial fan project" notice on every page.
- If Digital Extremes objects, set `NEXT_PUBLIC_GAME_ART=off` and redeploy: the site then shows
  text and shapes instead. Delete `apps/web/public/game` as well, because files there stay
  reachable by URL.

Polarity symbols are our own simplified drawings. There are no 3D models: Digital Extremes doesn't
offer them for reuse.
