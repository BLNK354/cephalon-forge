# Plan: all equipment and loadouts (V0.6)

Status: done. Phases A (weapons), B (companions), C (loadouts), D (Archwing and Necramechs), E
(Kitguns and Zaws) and F (K-Drives, Operator and Drifter, Railjack) are all done.

## The idea

Today the site only builds Warframes. V0.6 adds the rest of a player's equipment, one kind at a
time, each with its own builder, saving and sharing. Where it makes sense, it also gets the build
maker, typed requests and remixes. Then V0.6 lets a player put the pieces together as a loadout.

The master plan's V0.6 names primary, secondary and melee weapons, companions and their weapons,
Operator and Drifter "where feasible", loadouts, and how equipment works together. The master plan
also leaves room for "other supported equipment". This plan adds Archwing, arch-guns, arch-melee,
Necramechs, K-Drives, Railjack, Rivens, Kitguns, Zaws, Hounds and MOAs, and a build maker for
weapons and the other kinds where it can be done well.

The master plan's rule still applies: add each kind only once its data, mechanics, checks and
tests are ready. So the work is split into phases, and every step can go live on its own. The
Warframe builder keeps working the same way throughout.

V0.6 is now several times bigger than V0.5. The phases are in order of how much players use each
kind, so the most useful parts arrive first.

## What already exists

- **Source data** (WFCD warframe-items, pinned at `v1.1276.58`):
  - `Mods.json` has every mod kind, not just Warframe mods. That includes primary, shotgun,
    secondary, melee, stance, companion, Archwing, arch-gun, arch-melee, Necramech, K-Drive and
    Plexus (Railjack) mods.
  - Weapons with fixed stats are in their own files: primary (199), secondary (149), melee (216),
    sentinel weapons (24), arch-guns (20) and arch-melee (8).
  - So are companions: sentinels (17) and fixed-stat beasts such as Kavats, Kubrows, Vulpaphylas
    and Predasites. Archwings (5) are in their own file too.
  - Necramechs (Bonewidow and Voidrig) sit in `Warframes.json`; we drop them today.
  - Railjack armaments are in `Railjack.json`.
  - Weapon, melee and companion arcanes are in `Arcanes.json`; we drop them today.
- **Gaps in the source:**
  - Kitguns, Zaws, Hounds, MOAs, amps and K-Drives are listed only as parts, with no stats.
  - Railjack components (reactors, shields, engines) have random stats, like Rivens.
  - Melee classes (sword, nikana…), which stances need, aren't in the source.
  - The plan says, for each gap, what we write by hand from the wiki (with credit, as we did for
    Archon Shards) or ask the player to type in.
- **The engine:** slots, polarities, capacity, Forma, the stat sheet, effect parsing from mod text,
  conflicts, scoring, the build maker, remixes, typed requests and comparing. All of it assumes a
  Warframe today.
- **Saving and sharing:** saved builds, shared builds, the community pages, copying with credit,
  compare links, moderation and the Firestore rules for all of them.

## How each phase works

### Phase A: weapons (primary, secondary, melee)

**1. Weapon data (data release v3)** (done)

- The pipeline fetches `Primary.json`, `Secondary.json` and `Melee.json` at the pinned tag, with
  their SHA-256 in the manifest.
- `weapons.json` stores each weapon with DE's type (rifle, shotgun, bow, sniper, launcher, pistol,
  dual pistols, thrown, melee) and its in-game class.
- Weapon mods and arcanes went into their own files, `weapon-mods.json` and
  `weapon-arcanes.json`, so the Warframe files stay exactly as they were in v2.
- Compatibility is a rule: a slot, weapon types, named weapons, and tags. Groups such as "Rifle"
  (also bows, snipers and launchers) are written by hand; tags and classes come from pinned
  revisions of the Warframe Wiki's data tables (see `docs/DATA_SOURCES.md`).
- **Melee classes** come from the wiki's table rather than a hand-written list; every melee
  weapon has one and at least one stance (tested).
- Primary, secondary and melee arcanes join the catalog, and so do weapon pictures.
- New pages: `/weapons` and `/weapons/[id]`.
- The catalog grows a lot, but it's only read on the server; the browser gets only what each page
  sends it.

**2. The engine learns about equipment kinds and weapon stats** (done)

- An **equipment kind** describes what the engine took for granted until now:
  - the slots (a weapon's 8 plus Exilus and arcane; melee's stance slot);
  - max rank and capacity (Catalyst, rank-40 weapons, a stance's capacity like an aura's);
  - which mods fit;
  - which stats it has.

  Warframes become one kind, and their tests must pass unchanged.

- **Arsenal stats:**
  - damage by type and total damage;
  - critical chance and multiplier, and status chance;
  - fire rate (attack speed for melee), multishot, magazine and reload;
  - melee range.

  The rules are checked on the wiki and pinned in tests with real numbers. They include which mods
  add base damage, elemental mods adding a share of the modded damage, and two elements combining
  by their order in the slots (the weapon's own element combines last).

- **Damage numbers without enemies:**
  - average damage per shot, with critical hits averaged in;
  - burst damage per second;
  - sustained damage per second, counting reloads;
  - status hits per second.

  These are labelled "no enemies, armour or conditions". V0.7 adds enemies.

  As built: elemental mods add a share of the weapon's **base** damage (the wiki's worked example
  confirms it), each damage type is rounded to 1/32 of the base, and melee damage per second waits
  for step 4 because it needs the stance's combos. Data release v4 adds each weapon mod's
  `incompatibleModIds` (Critical Delay and Point Strike) from the wiki.

- Effects the arsenal doesn't count (on kill, on headshot, Galvanized stacks, combo multiplier) are
  listed as "not counted", with the reason.

**3. Primary and secondary builder** (done)

- `/builder/weapon/[id]`, the same editor as for Warframes, without the Warframe-only parts.
- **Saved builds** get a `kind` field. A missing `kind` means a Warframe build, so existing builds
  keep working. Other kinds store `itemId`. The Firestore rules check each kind's shape and deploy
  before the website.
- "My builds" shows every kind, with a filter.

  As built: `/builder/weapon/[id]` is its own editor (store, slots, collection, panels) that
  reuses the Warframe editor's cards, slot looks and panels, so the tuned Warframe editor didn't
  change. Forma is picked in the slot panel. Melee pages say the melee builder comes next. Weapon
  builds can't be shared, compared or remixed yet (steps 6 and 7).

**4. Melee** (done)

Stance slot, melee arcanes, attack speed, range, follow-through, and heavy-attack and slam damage
where the source gives them.

As built: melee weapons open in the same weapon builder. A combo multiplier slider (1× to 12×,
not saved) drives heavy attacks, heavy slams, Blood Rush and Weeping Wounds; normal attacks don't
change with it. The Melee panel shows the heavy attack (with its own critical chance, since True
Steel doubles for heavy attacks), wind-up, slam, heavy slam, slide and follow-through on 3
enemies. Killing Blow's heavy-only damage adds to Pressure Point; Seismic Wave multiplies slams.
Combo duration, Tennokai and stance combo damage aren't calculated: the data has no combo lists.

**5. Riven mods** (done)

- The player types in their Riven: which weapon it's for, its stats and their values.
- The engine checks the stats against the Riven rules on the wiki (how many positive and negative
  stats, and which stats are allowed). Values outside the weapon's usual range get a warning.
- A Riven is stored with the build, never shared separately.

As built: "Add a Riven" in the Mods tab opens a dialog for polarity, rank, capacity cost and 2 to 4
traits typed as the game shows them. The Riven belongs to the build's weapon and is saved in its
configuration. The engine checks it against the wiki's rules (2 or 3 bonuses, at most one curse,
the weapon class's traits, bonus-only and curse-only traits) and warns when a value is outside
what that rank rolls. The wiki says disposition is retired, so every weapon uses the 1.2 range.
Damage, critical, status, fire rate, multishot, magazine, reload, range, element and heavy-attack
traits count; faction, ammo, zoom, recoil, punch through and combo traits are listed as not
counted.

**6. Weapon build maker and typed requests** (done)

- **Goals:** sustained damage, burst damage, critical-focused, status-focused, and comfort
  (magazine, reload, ammo). Each has a score that adds up its parts, shown like Warframe scores.
- The same limits as for Warframes apply: Forma, mods you don't have, mods to include or leave
  out, and arcanes.
- **Typed requests** learn weapon words: "Soma Prime crit build, 2 forma, no Primed mods". The AI
  still only reads the request.
- In V0.7, the scores take enemies into account; the goals stay the same.

As built: the weapon builder has a Goal score panel with the five goals. Every line compares the
build with the same weapon unmodded (times its damage, its chance, metres of range added), so a
weapon never scores for what it does by itself. Targets sit near what strong builds reach with an
Orokin Catalyst; melee scores use a 5× combo. "Make a whole build" works like the Warframe one:
up to three builds (the Forma limit, about half, none), a stance chosen for capacity, the
player's Riven when it helps, and one of this site's arcane picks for the goal and weapon kind.
Typed requests name a weapon and a weapon goal, can leave out every Primed mod, and open the
weapon's builder; typed in a weapon's builder, a request that names nothing is for that weapon.
The makers and pickers now share one rule for which mods a player can have: the data's
"Expert" and "Intermediate" copies and the internal Pressure Point are left out.

Moved to step 7, because they need shared weapon builds: remixes of shared weapon builds, and
"learn from players' builds" counting public weapon builds.

**7. Sharing and comparing weapon builds** (done)

Publishing, the community pages (filter by kind), copying with credit, reporting and moderation,
and comparing two builds of the same kind of equipment. Then, as for Warframes: remixes of shared
weapon builds, and "learn from players' builds" counting liked public weapon builds.

As built: the weapon builder's Share button opens the same dialog, with weapon goals. A shared
copy now always says its `kind`, and a weapon build names its weapon in `itemId`; the daily job
gives builds shared before this their `kind`, so the Community page's new Equipment filter
(Warframes, Primary, Secondary, Melee) finds them after its next run. Cards, the shared page,
likes, comments, reports and moderation work the same for both kinds; the shared weapon page
shows the slots, arsenal stats, damage numbers and every goal's score, recalculated on the
server. "Copy to my builds" and "Remix" open the weapon builder, and saving credits the
original. Compare takes two builds of the same kind (two primaries, say) and lines up their
arsenal stats, damage, Forma, capacity, goal scores, mods and arcanes. The daily job counts liked
public weapon builds per weapon and goal, as for Warframes but without Rivens; once a weapon and
goal has enough of them, the weapon maker gives popular mods bonus points, puts popular arcanes
first and says which picks came from players.

### Phase B: companions

**8. Sentinels, fixed-stat beasts and companion weapons** (done)

- Data:
  - `Sentinels.json`, `Pets.json` and `SentinelWeapons.json`;
  - companion mods with kinds (any companion, robotic, beast, Kavat, Kubrow, sentinel…);
  - companion pictures.
- Stats: health, shield and armour after mods, and precept slots.
- Companion weapons are built like primary weapons.

As built: data release v5 adds 32 companions (12 sentinels, 20 Kubrows, Kavats, Vulpaphylas,
Predasites and the Helminth Charger) and 117 companion mods. Each companion's type and mod tags
come from the wiki's companion table (Module:Companions/data); our own list in
`authored/companion-mod-groups.ts` turns a mod's target ("Beast", "Robotic", "Kavat"…) into
those tags. Link mods follow the wiki and don't go on sentinels. Precepts are the mods whose
internal name says "Precept". Laika and Venari (part of a Warframe's ability), Hounds and MOAs
(step 9) and companion weapon Rivens are left out.

The 16 sentinel weapons come from `SentinelWeapons.json` with their wiki class (rifle, shotgun,
pistol, glaive…), so they take the mods of their type. Beast claws are separate weapons since
Update 37 and aren't in the WFCD files, so they come from the wiki's companion weapon table
(Module:Weapons/data/companion): 15 claws with posture slots. Claw mods and postures fit only
claws, and ordinary melee mods don't fit claws.

The `/companions` page lists sentinels and beasts and opens `/builder/companion/[id]`: 10 mod
slots, an Orokin Reactor, Forma, the capacity, Health, Shields and Armor at rank 30 (a sentinel's
rank 0 stats × 3.5; beasts have their rank 30 stats from rank 0), precepts in the order the
companion uses them, and links to build its weapons. Link mods are listed as not counted, since
they depend on the Warframe. Companion weapons open in the weapon builder, listed under a new
Companion filter on the Weapons page: no Exilus, arcane or Riven slot; claws have a posture slot
and a built-in Catalyst. Companion builds save privately (kind `companion`) and show in My
builds; companion weapons save as primary, secondary or melee builds. Sharing companion builds
comes with loadouts; the build maker comes in step 10.

**9. Hounds and MOAs** (done)

They're built from parts. We write the part stats by hand from the wiki, with credit, and check
that every part has stats.

As built: data release v6 lists the 4 MOA and 3 Hound Models as companions (`modular: "moa"` or
`"hound"`) and their 26 parts in `companion-parts.json`. The source names the parts but has no
stats, so `authored/companion-parts.ts` holds them, from the MOA and Hound wiki pages with their
revisions; the build fails when a part in the source has no stats or the other way round. Their
17 precepts (Hard Engage included, which lives outside the precept folders), the 3 Hound weapons
and 5 more robotic rifles (Cryotra, Helstrum, Multron, Tazicor, Vulcax) are now in the data too.

The companion builder shows a Parts panel for MOAs and Hounds: a Core, Gyro and Bracket for a
MOA, a Core, Bracket and Stabilizer for a Hound, and Gilded. A MOA starts from 350 of each stat; a
Hound's Core sets its base. Part bonuses add to mod bonuses and double when gilded (the wiki's
gilded tables and stat ranges agree); Forma needs gilding. A MOA's Bracket or a Hound's
Stabilizer adds a polarity to the fifth slot, after the four Penjaga (the wiki doesn't say which
slot). A MOA takes at most 2 MOA precepts; a Hound one Audit, one Denial and one Prospectus (the
wiki's incompatible pairs already say so). Hounds list the 3 Hound weapons, their Model's first;
sentinels and MOAs every other robotic weapon. Saved builds keep the parts in
`configuration.modular`, which only companion builds may carry.

**10. Companion build maker** (done)

- Goals: survival, and support (precepts and auras such as Vacuum).
- Companion weapons use the weapon goals.

As built: the companion builder has a Goal score panel with Survival and Support, and a "Make a
whole build" maker like the weapon one (Forma limit, keep my mods; for MOAs and Hounds, choose
the parts too). Toughness is calculated as effective health, Health × (1 + Armor ÷ 300) plus
Shields (the wiki's Warframe armour formula; it doesn't say what companions use), against the same companion with no mods or parts: survival gives it 80 points (all at
7×, which Enhanced Vitality, Calculated Redirection and Metal Fiber together reach), support 30
(at 3×). The rest come from this site's own picks with points, `COMPANION_PICKS` (Regen, Medi-Pet
Kit, Tek Assault for survival; Vacuum, Fetch, Charm, Guardian, Medi-Ray for support), which
mods that only fit some companions are part of. The maker puts the precepts that score first,
since companions use them top left first, and fills slots the goal has no use for with the
other goal's picks. Ungilded MOAs and Hounds get no Forma. Companion weapons already use the
weapon goals and maker in the weapon builder; the companion page says so.

### Phase C: loadouts

**11. Loadouts**

- A loadout has a name and points at the player's saved builds: Warframe, primary, secondary,
  melee, companion and companion weapon. Later phases add Archwing, arch-gun, arch-melee,
  Necramech, K-Drive and Operator.
- Changing a build changes every loadout that uses it. A deleted build is marked as missing.
- **Sharing** a loadout publishes a copy of each build inside it, so the shared loadout stays as it
  was shared.
- Pages: `/loadouts`, `/loadouts/[id]` and `/community/loadouts/[id]`.
- New Firestore collections `loadouts` and `publishedLoadouts`, with rules and rules tests.

Done. The companion weapon slot takes weapon builds whose weapon only companions use (sentinel
weapons and beast claws, saved as primary, secondary or melee builds); the other weapon slots
leave them out. A loadout can be shared only when each of its builds exists and has no problems. Shared
loadouts are unlisted (by link only), and a shared loadout includes companion builds, which
can't yet be shared on their own. The rules compare each copy with the saved build, which is six
reads at most; with the profile, block and activity checks that's the ten one write may use, so
moderators block players from sharing loadouts, not single loadouts. Each copy's check is kept
short, because rules stop after a set number of steps: a test shares six builds with every slot
filled.

**12. How the pieces work together, and comparing loadouts**

- **Auras on weapons:** Rifle Amp, Pistol Amp, Steel Charge and the like raise the loadout's weapon
  stats, marked "from your Warframe's aura".
- **Notes**, each with its reason:
  - damage types the loadout lacks;
  - whether each weapon leans on critical hits or status;
  - companion mods that need something the loadout doesn't have.

  They're labelled as notes, not scores.

- **Making a whole loadout:** the build maker makes each piece for one shared goal ("Steel Path
  survival loadout"). It's one typed request, with an explanation per piece.
- **Comparing two loadouts** slot by slot.

Done. Rifle Amp, Pistol Amp, Shotgun Amp, Dead Eye and Steel Charge add to base damage like
Serration on the weapons their wiki pages name, and Elemental Focus adds status chance to every
weapon; companion weapons get nothing, since no page says auras reach them. The numbers are worked
out on the server (`/api/loadout-summary`), because the game data is too big to send. The notes
are: which weapons lean on critical hits or status (this site counts 25% chance or more), damage
types no weapon deals (a type under 5% of a hit doesn't count), an aura that helps none of the
loadout's weapons, companion weapons that companion can't carry, mods that need a weapon the
companion hasn't got, and a sentinel weapon without Assault Mode, which the wiki says doesn't
attack. Making a whole loadout maps one of seven loadout goals to a goal per piece (this site's own
table, `LOADOUT_GOAL_PLANS`), makes each piece with its own maker on the server
(`/api/make-loadout`, about a second for six pieces), and shows each piece with why before saving
the builds and the loadout. A typed loadout request (`/api/loadout-request`) counts as one typed
request; the AI only names the items and the goal, and the game data decides which slot each
weapon goes in. Comparing shows each slot, each weapon's damage with its own loadout's aura, and
both loadouts' notes.

### Phase D: Archwing and Necramechs

**13. Archwing, arch-guns and arch-melee**

- The data is in the source with fixed stats.
- Archwing is built like a Warframe (abilities, survival, speed). Arch-guns and arch-melee are
  built like weapons.
- Arch-guns are also the heavy weapon used in normal missions, so they appear in both kinds of
  loadout.
- The build maker covers all three.

Done. Release v7 adds the 5 Archwings, 15 Archwing mods, 20 arch-guns and 8 arch-melee. The
source's Archwing health, shield and energy are rank 0 values; the rank 30 values add the gains
the wiki's Archwing page lists for Update 34 (250 health, 200 shields, 50 energy), written by hand
in the pipeline. Arch-gun heavy weapon stats come from the wiki weapon module's Atmosphere entry.
The Archwing builder shows the rank 30 stats with mods (health, shields, armour, energy, flight
speed and the four ability stats) and has survival, abilities and speed goals for its scores and
build maker. Arch-guns and arch-melee use the weapon builder, without Exilus or arcane slots;
arch-guns switch between their space and heavy weapon numbers. Loadouts gain four pieces: the
heavy weapon (an arch-gun build, counted with its heavy weapon stats), the Archwing, its arch-gun
and its arch-melee. A typed loadout request puts a named arch-gun in the Archwing's slot when the
request also names an Archwing or arch-melee, and in the heavy weapon slot otherwise. Shared
loadouts keep those four pieces in a second document (`publishedLoadouts/{id}/more/pieces`),
written in the same batch, so no write reads more than ten documents. Not done yet: arch-gun
arcanes and Rivens, and sharing Archwing or arch weapon builds on their own outside a loadout
(arch weapon builds can be published like other weapon builds).

**14. Necramechs**

- Bonewidow and Voidrig come back into the catalog as their own kind, with Necramech mods.
  Necramechs carry arch-guns, so those builds are shared with Phase D's arch-gun builds.
- The build maker covers Necramechs.

Done. Release v8 adds Bonewidow and Voidrig as their own kind, with the 28 Necramech mods (all
fit both). The source's Necramech health, shield and energy are rank 0 values; the max rank
values add what the wiki's Necramech page lists for Update 34 (1000 health, 200 shields, 50
energy), giving Bonewidow 2880 health, 630 shields and 225 energy and Voidrig 2400, 1050 and 225.
The builder treats a Necramech as rank 40 with five Forma (80 capacity with a reactor) and 12 mod
slots, and shares the Archwing builder: health, shields, armour, energy, sprint speed and the four
ability stats, with survival and abilities goals for its scores and build maker. Intrinsics'
bonus health and shields are not counted, and the Pugil melee can't be modded so it isn't built.
A Necramech fires an arch-gun with its heavy weapon stats, so its gun is the loadout's heavy
weapon piece; a loadout with a Necramech and no heavy weapon gets a note. Loadouts gain a
Necramech piece, kept in the shared loadout's second document; that batch now reads at most 16
of the 20 documents rules allow. A typed loadout request reads a named Necramech. Not done yet:
sharing a Necramech build on its own outside a loadout.

### Phase E: modular weapons

**15. Kitguns and Zaws**

- These are built from parts (chamber, grip and loader; strike, grip and link). We write the part
  stats by hand from the wiki, with credit.
- The builder picks the parts first, then the mods. Kitgun and Zaw arcanes come in.
- The weapon build maker covers them once the part stats are verified.

Done. Release v9 adds 34 modular weapons: 12 Kitguns (six Chambers, each as a secondary and a
primary) and 22 Zaws (11 Strikes, each one-handed and two-handed), with 56 parts (10 Kitgun grips,
20 loaders, 10 Zaw grips and 16 links) and the 16 Kitgun and Zaw arcanes. The part stats are
written by hand from the wiki's data modules, with credit. Each weapon is stored with its default
parts' stats, so lists, mods and the weapon page work as for any weapon; the builder's Parts panel
picks the grip and loader or link and whether it is gilded, and the engine recalculates the
weapon's stats from them. The formulas were checked against the wiki's Zaw Stats table (five
builds) and its generated Kitgun builds (three). A gilded Kitgun or Zaw takes Forma and a second
arcane slot for Kitgun or Zaw arcanes; the maker fills it. Zaw heavy attack, slam and slide
numbers aren't shown (the wiki has none), and the source has no Kitgun art.

### Phase F: other systems (where feasible)

**16. K-Drives**

- Parts and K-Drive mods. Stats are shown only where the wiki gives them.
- No build maker: K-Drive builds are about tricks and feel, which a score can't judge well.

Done. Release v10 adds the five K-Drives (one per board: Bad Baby, Feverspine, Flatbelly,
Needlenose and Runway), their 15 other parts and the 23 K-Drive mods, from WFCD's `Misc.json` and
`Mods.json`. The wiki says the parts are cosmetic and every K-Drive has the same stats, so the
board names the build and the noses, reactors and jets are only listed. The builder shows Speed,
Boost Speed, Jump Height and Jump Charge Time (written by hand from the wiki), with 8 slots and a
Reactor; double jump height starts at 0 and trick mods have no number, so they aren't shown. A
K-Drive build saves like an Archwing's and goes in a loadout's new K-Drive piece. No score, no
maker, and the loadout maker skips K-Drives.

**17. Operator and Drifter**

- Amps (prism, scaffold and brace; part stats written by hand from the wiki), Focus school, and
  Operator and Amp arcanes.
- The build maker covers amps, on damage numbers like weapons.

Done. Release v11 adds the 24 Amp parts (7 prisms, scaffolds and braces, and the Mote Amp's
three), 36 Operator and Amp arcanes and the five Focus schools with their 105 nodes. Part stats
are written by hand from the wiki. An Amp build is one prism with a scaffold, brace, Focus
school, two Amp arcanes and two Operator arcanes; the builder shows Amp energy and each fire's
damage while firing and over time, counting the brace, Madurai's Amp energy passives and Amp
arcanes. The Amp maker, on the builder page, tries every scaffold, brace and pair of Amp arcanes
for the prism. Amp builds go in a loadout's new Operator and Amp piece; the loadout maker skips
it. Operator arcanes and other Focus nodes are shown as text, not numbers. The Drifter has no
build of its own: its gear is the Operator's.

**18. Railjack**

- Plexus mods (integrated, battle and tactical), armaments from the source, and components whose
  random stats the player types in, like Rivens.
- Decide in this step whether a build maker is worth it. Railjack's mechanics are the least covered
  by the source.

Done. Release v12 has the Railjack, its 52 components, 154 armaments and 49 Plexus mods. The
builder counts plain Plexus bonuses, typed-in component rolls and armament damage, and lists
conditional mods as text. Decision: no build maker, since most Plexus mods only work under a
condition and every house component rolls its own stats. Railjack builds go in a loadout's new
Railjack piece; the loadout maker skips it.

### At the end of every phase

Update the README milestones, `ARCHITECTURE.md`, `DATA_SOURCES.md` (new files and anything written
by hand) and this plan's status, then run the full browser test run. After Phase A, the header
changes to V0.6.

## Which kinds get the build maker

| Kind                                    | Builder | Build maker, typed requests, remixes |
| --------------------------------------- | ------- | ------------------------------------ |
| Primary, secondary, melee (with Rivens) | yes     | yes (Phase A)                        |
| Sentinels, beasts, Hounds, MOAs         | yes     | yes (Phase B)                        |
| Companion weapons                       | yes     | yes (Phase B)                        |
| Whole loadouts                          | yes     | yes (Phase C)                        |
| Archwing, arch-guns, arch-melee         | yes     | yes (Phase D)                        |
| Necramechs                              | yes     | yes (Phase D)                        |
| Kitguns, Zaws                           | yes     | yes, once part stats are verified    |
| Operator amps                           | yes     | yes (Phase F)                        |
| K-Drives                                | yes     | no: no fair score for tricks         |
| Railjack                                | yes     | no: conditional mods, rolled parts   |

## Still not planned

Exalted weapons (Exalted Blade and similar, modded through their Warframe), Parazon mods and
Tektolyst artifacts. Say if you want any of them.

## Risks

- **Weapon maths is easy to get subtly wrong** (elemental order, which mods are base damage). Every
  rule gets a wiki link and a test with real numbers before the UI shows it.
- **Hand-written data** (melee classes, Kitgun, Zaw, Hound, MOA and amp parts) can go stale after a
  game update, and the importer can't detect it. `DATA_SOURCES.md` lists each file to recheck, as
  it does for Archon Shards.
- **Size:** about 1,000 more items, plus their pictures. Watch page load size and repository size,
  and load each kind only where it's needed.
- **Free tiers:** more collections and pages mean more Firestore reads, and a loadout page reads up
  to six builds or more. Shared loadouts are single documents (copies), so a shared page is one
  read. The AI still only reads requests, so its free allowance is used the same way as today.
- **Length:** this is the biggest release so far. Each step is shippable, so it can be paused after
  any phase without leaving anything half-done.
