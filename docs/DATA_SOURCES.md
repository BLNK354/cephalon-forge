# Data sources

## WFCD warframe-items (catalog)

|                  |                                                                            |
| ---------------- | -------------------------------------------------------------------------- |
| Repository       | https://github.com/WFCD/warframe-items                                     |
| Licence          | MIT (the collection and code). Game data itself © Digital Extremes Ltd.    |
| Reviewed         | 2026-12-17                                                                 |
| Version in use   | `v1.1276.58` (data release `v5`), game update 45.0.2 as reported by source |
| Files used       | `Warframes`, `Mods`, `Arcanes`, `Primary`, `Secondary`, `Melee`,           |
|                  | `Sentinels`, `Pets`, `SentinelWeapons` (`.json`)                           |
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
- Shotgun Chipflip is typed "Primary Arcane" but only fits shotguns in game. Arcanes named
  "Shotgun …" or "Bow …" fit only that weapon type, whatever the type says (`ARCANE_TYPE_FROM_NAME`).
- A weapon's `type` is DE's, not the in-game class: crossbows like Zhuge are "Rifle", so they take
  rifle mods, which is right. Classes come from the wiki (below).
- Weapons missing from the wiki are treated as unreleased or not player-usable and excluded:
  Enkaus, the Doppelganger Grimoire and Dark Split-Sword. So are Sirocco (an Operator amp listed
  as a pistol) and the wiki class "Exalted Weapon" (Exalted Blade and the like). Zaw Strikes,
  grips and links are read as parts of the hand-written Zaws (below).

## Warframe Wiki (weapon classes, companion types and mod tags)

|                  |                                                                                 |
| ---------------- | ------------------------------------------------------------------------------- |
| Site             | https://wiki.warframe.com                                                       |
| Licence          | CC BY-NC-SA 3.0 (non-commercial, attribution, share-alike)                      |
| Reviewed         | 2026-12-17                                                                      |
| Pages used       | `Module:Weapons/data/primary` rev 2830076, `…/secondary` rev 2830876,           |
|                  | `…/melee` rev 2832340, `…/companion` rev 2830824, `Module:Mods/data` rev        |
|                  | 2830235, `Module:Companions/data` rev 2830662, `Module:Weapons/data/archwing`   |
|                  | rev 2822807                                                                     |
| How it's fetched | `action=raw` of each pinned revision; SHA-256 recorded in each release manifest |
| Attribution      | Shown on every catalog page and stored in each manifest                         |

**Why:** the WFCD files say which weapon a mod's text mentions, but not which weapons a mod
actually fits. The wiki's Lua tables list each weapon's class (Nikana, Glaive…) and compatibility
tags, and each mod's required and forbidden tags. We take only these facts, not any text, and only
for this non-commercial site. `data-pipeline/src/lua-table.ts` reads the tables without running
them.

**How a weapon mod is matched** (`data-pipeline/src/normalize/weapon-mods.ts`):

- The mod's group ("Rifle", "Shotgun", "Melee"…) maps to DE weapon types in the hand-written
  `data-pipeline/src/authored/weapon-mod-groups.ts`.
- The wiki's compatibility tags are **any of**; its incompatibility tags rule a weapon out.
- Two tags the wiki leaves off some weapons are added from other data: `SEMI_AUTO` from the
  trigger, `THROWN` from the Glaive class. Tags are compared without spaces, in capitals.
- Stances match by tag or by class name. A mod naming a weapon fits its family ("Soma" covers
  Soma Prime) unless it names an exact variant.
- Flawed and Conclave copies take the wiki entry of the mod with the same name.
- Mods that can't be fitted together come from the wiki's `Incompatible` field (from release
  v4). Names are matched without "Flawed " and without case, and both mods list each other.
- One mod is left unresolved on purpose: Harrowing Spire (a Bayonet stance for Vinquibus, whose
  tag the wiki spells differently). It fits no weapon until the wiki agrees with itself.

**Companions** (`data-pipeline/src/normalize/companions.ts`, from release v5):

- Sentinels come from `Sentinels.json`, beasts from `Pets.json`. Each one's type (Kavat,
  Vulpaphyla…) and mod tags (`KAVAT_MOD`, `SENTINEL_MOD`…) come from `Module:Companions/data`.
  Wyrm Prime is filed there under Wyrm's internal name, so a companion is also matched by name.
- A companion mod's target ("Companion", "Beast", "Robotic", "Kavat"…) maps to those tags in the
  hand-written `data-pipeline/src/authored/companion-mod-groups.ts`. When the wiki lists a mod's
  tags, they win: that's how Link mods stay off sentinels.
- Sentinel weapons come from `SentinelWeapons.json` and take their class from
  `Module:Weapons/data/companion`. Beast claws aren't in the WFCD files at all, so they come from
  that wiki table (stats, attacks, block angle and tags; no pictures).
- Facts written by us, checked on the wiki on 2026-12-18 and to recheck after companion changes:
  a sentinel's stats grow to 3.5× by rank 30 (Sentinel page, "Max Stats"); beasts have their rank
  30 stats from rank 0 (Update 37); companion weapons have no Exilus or arcane slots (Sentinel
  page); claws have a pre-installed Catalyst and a posture slot (Kavat page); companions have 10
  mod slots and 30 capacity.

**MOAs and Hounds** (from release v6):

- The Models ("Para Moa", "Bhaira Hound") and parts ("Drex Core", "Frak Stabilizer") come from
  `Pets.json`, which has no stats for them. Their stats, the base 350 health, shields and armour,
  the four Penjaga slots, each part's extra polarity and precept, and each Hound Model's weapon
  are written by hand in `data-pipeline/src/authored/companion-parts.ts` from
  [MOA (Companion)](<https://wiki.warframe.com/w/MOA_(Companion)>) rev 2822726 and
  [Hound (Companion)](<https://wiki.warframe.com/w/Hound_(Companion)>) rev 2833726, read
  2026-12-19. The build fails when a part in the source has no entry there, or the other way
  round. Recheck them when those pages change.
- Bonuses are stored as built. The MOA page's gallery gives those, and its crafting tables give
  the gilded values (twice as much), which match its stat ranges; the Hound page says Bracket
  bonuses double once gilded.
- Which MOA and Hound precepts limit each other is written by hand too (`EXCLUSIVE_PRECEPTS`).
  Hard Engage counts as a precept although its path doesn't say so.
- Hound weapons and the five MOA-era robotic rifles come from `SentinelWeapons.json` and the
  wiki's companion weapon table like sentinel weapons. Hound weapons (class "Melee") take the
  melee mods the wiki doesn't mark as not for `HOUND_WEAPON`.

The companion goal scores' points for precepts and other mods (`COMPANION_PICKS` in
`packages/build-engine/src/companion-generate.ts`) are this site's opinion, not game data, like
the weapon maker's arcane picks. Armour's damage reduction, armour ÷ (armour + 300), is the Warframe formula from the
wiki's [Armor](https://wiki.warframe.com/w/Armor) page, read 2026-12-20; the page doesn't say
what companions use, so using it for them is an assumption.

Recheck the revisions when a game update adds weapons, classes or companions: update them in
`data-pipeline/src/config.ts`, fetch again and read the build report.

**Loadouts (V0.6, step 12):** which weapons each aura reaches comes from the wiki pages
[Rifle Amp](https://wiki.warframe.com/w/Rifle_Amp), [Pistol Amp](https://wiki.warframe.com/w/Pistol_Amp),
[Shotgun Amp](https://wiki.warframe.com/w/Shotgun_Amp), [Dead Eye](https://wiki.warframe.com/w/Dead_Eye),
[Steel Charge](https://wiki.warframe.com/w/Steel_Charge) and
[Elemental Focus](https://wiki.warframe.com/w/Elemental_Focus), read 2026-12-20 (rule
`auraWeaponBonus`). The aura's amount itself is read from the mod's text in the WFCD data. No page
says auras reach companion weapons, so they're left out; that's an assumption. The note that a
sentinel's weapon doesn't attack without Assault Mode (or its own attack precept) comes from the
[Assault Mode](https://wiki.warframe.com/w/Assault_Mode) page, read the same day. The thresholds
for the notes (25% chance to lean on critical hits or status, 5% of a hit to count a damage type)
and the goal each piece gets when making a whole loadout are this site's own choices, not game data.

**Archwing (V0.6, step 13):** arch-gun and arch-melee classes and compatibility tags come from
`Module:Weapons/data/archwing`, and each arch-gun's heavy weapon stats from its `Atmosphere` entry
there. Wiki entries without an `InternalName` (Mandonel) are matched by name. The WFCD files give
an Archwing's health, shields and energy at rank 0 only; the rank 30 values add the gains the
wiki's [Archwing](https://wiki.warframe.com/w/Archwing) page lists for Update 34 (+250 health,
+200 shields, +50 energy), written in `data-pipeline/src/normalize/archwings.ts` and checked
against the wiki's numbers for each Archwing on 2026-12-21. The page also says Health, Shield,
Energy and Armor mods multiply the rank 30 values (rule `archwingStats`). The Archwing goals and
their targets (`ARCHWING_GOAL_RULES`) are this site's own choices. Arch-gun arcanes and arch weapon
Rivens aren't modelled yet.

**Necramechs (V0.6, step 14):** Bonewidow and Voidrig come from WFCD's `Warframes.json`
(category `MechSuits`), with rank 0 health, shields and energy. The max rank values add the gains
the wiki's [Necramech](https://wiki.warframe.com/w/Necramech) page gives in its Update 34 notes
(+1000 health, +200 shields, +50 energy), written in `data-pipeline/src/normalize/necramechs.ts`
and checked on 2026-12-21: Bonewidow 2880 health, 630 shields, 480 armour, 225 energy; Voidrig
2400, 1050, 385, 225. The same page gives 12 mod slots and rank 40 after five Forma (each adds
two ranks), so the builder assumes rank 40 and 80 capacity with a reactor (rule
`necramechSlots`). Intrinsics' +25% health and shields at rank 9 are not counted, and the
default Pugil melee can't be modded. The Necramech goals and their targets
(`NECRAMECH_GOAL_RULES`) are this site's own choices.

**K-Drives (V0.6, step 16):** the boards and parts come from WFCD's `Misc.json` (type "K-Drive
Component"), the mods from `Mods.json` (type "K-Drive Mod"). WFCD has no K-Drive stats. The
wiki's [K-Drive](https://wiki.warframe.com/w/K-Drive) page (rev 2820825, read 2026-12-22) says
the parts are purely cosmetic and every K-Drive has 18 speed, 21 boost speed, 2.5 jump height, a
1.5 s jump charge time and 0 double jump height; [Module:Vehicles/data](https://wiki.warframe.com/w/Module:Vehicles/data)
(rev 2655569) gives the same speed and boost. These are written in
`data-pipeline/src/normalize/kdrives.ts`. The [Mod](https://wiki.warframe.com/w/Mod) page
(rev 2832470) gives K-Drives 8 slots. Poppin' Vert (double jump height from 0), Vapor Trail's
energy-fed boost and trick mods aren't counted.

**Operator and Amps (V0.6, step 17):** Amp parts come from WFCD's `Misc.json` (type "Amp"),
Operator and Amp arcanes from `Arcanes.json`, and Focus nodes from `Mods.json` (type "Focus
Way"; placeholder numbers like `|VAL|` are dropped from their text). WFCD has no Amp stats, so
`data-pipeline/src/authored/amps.ts` is written by hand from the Warframe Wiki (CC BY-SA 3.0),
read 2026-12-22: [Module:Weapons/data/modular](https://wiki.warframe.com/w/Module:Weapons/data/modular)
(rev 2821326) for each prism's and scaffold's fire (trigger, fire rate, energy a shot, charge,
burst, damage, multishot, crit, status, range); the [Amp](https://wiki.warframe.com/w/Amp) page
(rev 2827463) for brace bonuses and the base 100 energy recharging at 30 a second after 2 s; the
brace pages (Clapkra 2618540, Juttni 2608387, Lohrin 2608392, Anspatha 2680827, Suo 2608398,
Plaga 2655176, Certus 2779470); and [Mote Amp](https://wiki.warframe.com/w/Mote_Amp) (rev
2798752: no second fire and no brace bonus). Madurai's Inner Gaze (+40% Amp energy) and Eternal
Gaze (+60% recharge) are counted at full rank when Madurai is chosen.

**Railjack (V0.6, step 18):** turrets come from WFCD's `Railjack.json` and Plexus mods from
`Mods.json` (the CrewShip folders). Ordnance and the Tunguska Cannon come from the Warframe Wiki's
[Module:Weapons/data/railjack](https://wiki.warframe.com/w/Module:Weapons/data/railjack) (rev
2817340, CC BY-SA 3.0, saved as `wiki-railjack.lua`). The Railjack's own stats and its
components' ranges are written by hand in `data-pipeline/src/authored/railjack.ts`, read
2026-12-22: [Railjack/Main](https://wiki.warframe.com/w/Railjack/Main) (rev 2827316),
[Engines](https://wiki.warframe.com/w/Engines) (rev 2786980), [Shield
Array](https://wiki.warframe.com/w/Shield_Array) (rev 2825987),
[Plating](https://wiki.warframe.com/w/Plating) (rev 2790258),
[Reactor](https://wiki.warframe.com/w/Reactor) (rev 2825978),
[Railjack/Components](https://wiki.warframe.com/w/Railjack/Components) (rev 2827317),
[Plexus](https://wiki.warframe.com/w/Plexus) (rev 2827319) and [Plexus
Mods](https://wiki.warframe.com/w/Plexus_Mods) (rev 2790133). Turret heat, house and Mk III
traits, Intrinsics and Plexus effects with a condition aren't counted.

## Kitguns and Zaws (authored)

`data-pipeline/src/authored/modular-weapons.ts` is written by hand from the
[Warframe Wiki](https://wiki.warframe.com/) (CC BY-SA 3.0), read on 2026-12-22. WFCD has the
Zaw Strikes, grips and links (`Melee.json`, type "Zaw Component") without stats, and no Kitgun
parts at all.

- [Module:Modular/data](https://wiki.warframe.com/w/Module:Modular/data) rev 2826491: each
  Chamber's damage and fire rate per grip, beam range, magazine sizes, crit and status; loaders,
  Zaw grips, links and Strikes, and the two-handed damage factor.
- [Module:Weapons/data/modular](https://wiki.warframe.com/w/Module:Weapons/data/modular)
  rev 2821326: each Kitgun's class, compatibility tags, Exilus polarity, trigger and Riven
  disposition.
- [Zaw](https://wiki.warframe.com/w/Zaw) rev 2821328: each Strike's one- and two-handed class,
  stance polarity and range, and that a Zaw adds its Strike's, grip's and link's stats.
- [Kitgun](https://wiki.warframe.com/w/Kitgun) rev 2821327 and
  [Module:Modular/data/kitgun](https://wiki.warframe.com/w/Module:Modular/data/kitgun)
  rev 2787290: a beam Chamber's grip sets its damage and range; the generated builds give Gaze
  and Vermisplicer 12 fire rate with every grip, which is used instead of the per-grip beam
  numbers in Module:Modular/data.

The formulas were checked against the wiki's Zaw Stats page (rev 2659550: Balla/Korb/Jai 248
damage at 0.949 speed, Cyath/Jayap/Jai, Plague Keewar/Seekalla/Vargeet II Ruhang,
Dokrahm/Shtung/Ekwana Ruhang II and Sepfahn/Peye/Vargeet Jai II) and the generated Kitgun builds
(Gaze/Killstream/Haymaker, Tombfinger/Splat/Tremor, Rattleguts/Thymoid/Shrewd). A Zaw's stance
tag is the one its class's other weapons use. The build checks fail when a WFCD Zaw part has no
hand-written stats, or the other way round, so a new part shows up on the next data build. The
wiki has no Zaw heavy attack, slam or slide numbers, so none are shown. The default parts
(Ramble or Shrewd with Arcroid; Laka or Jayap with Jai) are this site's choice.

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

Frame portraits, weapon, companion and MOA and Hound part pictures, mod art, arcane, shard, Forma and Reactor icons come from the `data/img` folder of
the same pinned warframe-items tag. `pnpm data:images` downloads, shrinks and saves them in
`apps/web/public/game`, named by our own ids. Run it again after publishing a data release. Beast
claws have no picture in the source, so they show their name instead.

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
