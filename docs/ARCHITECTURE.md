# Architecture notes

The full product plan lives outside the repo (`Warframe_Build_Lab_Master_Plan.md`, written under the
provisional name "Warframe Build Lab"). This file records the decisions actually made in the code.

## Decisions

| Topic             | Decision                                                                             |
| ----------------- | ------------------------------------------------------------------------------------ |
| Name              | Cephalon Forge ("Tenno Forge" was already used by several Warframe tools)            |
| Package manager   | pnpm workspaces                                                                      |
| Auth methods      | Google + email/password (Milestone E)                                                |
| Frontend          | Next.js 16 App Router, React 19, Tailwind 4                                          |
| TypeScript        | 6.0 (TS 7 isn't supported by typescript-eslint yet)                                  |
| Linting           | ESLint 10 flat config (root for packages, Next config for the web app)               |
| Validation        | Zod 4                                                                                |
| Tests             | Vitest; rules tests with `@firebase/rules-unit-testing` on the emulator              |
| Hosting / backend | Free tiers only: Firebase Spark (Auth, Firestore) + Vercel Hobby. No Cloud Functions |
| Local project id  | `demo-cephalon-forge` (emulator-only, needs no real Firebase project)                |

## Boundaries

- **`packages/build-engine`** never imports React, browser APIs, Firebase or AI code. Its tsconfig
  excludes DOM types to enforce this.
- **`packages/shared`** holds the contracts (Zod schemas) used by the web app, pipeline and engine.
- **The browser writes user data directly** (Spark has no Cloud Functions; emailed codes are the one
  exception, see "Signing up"). `firestore.rules` is the
  only server-side guard, so it validates every write field by field; see "Saved builds".
- **Game data is static, versioned JSON**, published as immutable releases with a manifest
  (`GameDataManifestSchema`). Firestore only holds the `system/gameDataCurrent` pointer.

## Game-data pipeline

```
pinned source tag ──fetch──▶ raw/ (local, SHA-256 recorded)
                  ──build──▶ staging/<release>/  (normalize → schema/duplicate/reference checks
                                                  → diff vs previous release → report.md)
       human review of report.md
                  ──publish─▶ releases/<release>/ (immutable) + current.json + current.generated.ts
```

- Raw records go through loose Zod schemas first, so a source format change fails the import
  instead of producing quietly wrong data.
- IDs are slugs of names (`saryn-prime`, `primed-flow`). Suffixes are only added when two source
  records share a name (`flow-beginner`). The build blocks any release that changes the id of an
  existing source record.
- Mod compatibility: a family name ("Frost") covers all its variants; a full variant name
  ("Excalibur Umbra") covers only that Warframe. Treating Prime/Umbra as part of the base family
  is our inference, not something the source states.
- The web app imports the current release at build time through `@cephalon-forge/game-data`, so
  catalog pages are fully static. Serving releases from a CDN or storage bucket is possible later without
  changing the loader's API.

## Versioning

Every saved build records `gameDataVersion`, `schemaVersion` (`SCHEMA_VERSION` in shared) and
`calculationVersion` (`CALCULATION_VERSION` in the engine).

## Arsenal interface

- **Drag and drop** (`components/builder/DragLayer.tsx`, dnd-kit) covers mods, arcanes, shards and
  Forma. `drag.ts` decides what fits where, using the engine's own rules. Every drag also has a
  click path (choose a slot, press a card; pick up a Forma, press a slot), which is what keyboard
  and screen reader users rely on, so keep both working.
- **Shards need an effect**, so a placed shard is a `shardDraft` in the editor store and only joins
  the build once an effect is chosen.
- **3D effects are CSS only.** `tilt.ts` sets two CSS variables from the pointer and `globals.css`
  does the rest, without React renders. All of it is off under `prefers-reduced-motion`.
- **Art** goes through `lib/gameArt.ts`, and every use has a fallback. See `docs/DATA_SOURCES.md`.
- **The look** ("Orbiter console") lives in `globals.css`: `.hud` panels with cut corners and gold
  ticks, `.btn-primary` / `.btn-secondary`, `.eyebrow`, `.skeleton`. It borrows only the feel of the
  game: no logos, icons or layouts from it. `corner-shape: bevel` falls back to rounded corners in
  browsers without it.
- **Navigation** is `layout/SiteNav.tsx`: an Arsenal menu (its list is `lib/arsenal.ts`, also used
  on the home page), an Account menu, and a single Menu panel on phones.
- **Stats stay on screen**: the column holding the stats is `sticky` from `lg`/`xl` up and scrolls
  on its own when it's taller than the window. `ChangeMarker` flashes ▲/▼ and the size of a change
  next to a stat after an edit (`aria-hidden`; the stat itself is what screen readers read).

## Build engine (Milestone C)

`calculateBuild(input, catalog)` is pure: the caller passes the Warframe and mod data in, so the
engine never loads anything. It returns capacity, per-slot drain, the minimum Forma count,
errors, warnings, and the list of game rules it relied on.

- **Rule registry** (`src/rules/registry.ts`): every rule records its sources and a status:
  `verified`, `conflicting` (sources disagree; we follow the most specific one) or `unverified`.
  Using an unverified rule produces a warning instead of a silent result.
- **Reference tests** reproduce the wiki's worked examples (Serration 14 → 7 matched, Steel Charge
  +9 → +18 matched, 78 max capacity with Reactor and matching Steel Charge, Primed Steady Hands
  12), plus the full mismatch rounding table.
- **Slots:** 1 aura (2 for Jade), 1 Exilus, 8 normal. Slot ids: `aura-1`, `aura-2`, `exilus`,
  `mod-1`…`mod-8`. Forma choices are stored as `polarityOverride` on the slot.
- **Forma count** is position-independent: polarities can be swapped between slots for free, so
  only new polarities cost Forma (by kind: Forma, Umbra Forma, Omni Forma).
- **Editor state** lives in a Zustand store per mounted editor (`apps/web/src/stores`); every edit
  recalculates through the engine. Nothing is written to Firestore.

## Stats (Milestone D)

- **Effects come from source text, not hand-typed numbers.** `src/effects.ts` holds the
  calculation metadata: whole-line patterns like `^±N% Ability Strength$`. Each equipped mod's
  `rankDescriptions[rank]` is matched line by line. Anything that doesn't match exactly
  (conditions, resistances, parkour, squad auras) is reported as not calculated.
- **Ability stats** start at 100% and mod bonuses add. Energy cost multiplier =
  max(200% − Efficiency, 25%). Range uses the same stacking rule, flagged unconfirmed.
- **Health, Shields, Energy, Armor:** bonuses add and multiply the rank 30 value. The data
  source's base stats are rank 0 (Frost 270 Health → 370 at rank 30), and the rank 30 bonus is
  per-Warframe and not in the data, so the engine reports the bonus only (`value: null`).
- **Sprint Speed** = source sprint stat × (1 + bonuses).
- A test walks every mod in the catalog and fails if a line naming a supported stat doesn't parse,
  so new phrasing in a future data release can't be silently ignored.
- `CALCULATION_VERSION` is `0.3.0`.

## Arcanes and Archon Shards

- **Slots:** `arcane-1`, `arcane-2`, `shard-1`…`shard-5`. A shard slot stores the shard id and the
  chosen effect id (`configuration`). Empty slots aren't stored, so older builds load unchanged.
- **Checks** (`src/extras.ts`): unknown ids and foreign shard effects block saving; the same arcane
  twice is a build problem that can still be saved as a draft.
- **Calculation:** their effect text goes through the same patterns as mods. Shard Ability Strength
  and Duration add to mod bonuses. Flat amounts ("+150 Health") are kept apart from percent bonuses
  (`flat` and `bonus` on each stat line) because they're added after them.
- A shard that gives Shields or Energy to a Warframe without that stat adds nothing and warns.

## Weapons (V0.6, step 1)

- Data release v3 adds `weapons.json`, `weapon-mods.json` and `weapon-arcanes.json`. The Warframe
  files are byte-identical to v2.
- A weapon mod's `compatibility` is `{kind: "rule", slot, weaponTypes, weaponIds, anyOfTags,
excludedTags}` or `{kind: "unresolved"}`. `weaponModFits` and `weaponArcaneFits` in shared decide
  what fits; the pipeline's checks fail a release if a mod (other than Conclave) fits nothing or a
  weapon fits fewer than ten standard mods.
- Weapon class and tags come from the Warframe Wiki's data tables, read by a small Lua table parser
  (`data-pipeline/src/lua-table.ts`) that never runs the code.
- `/weapons` and `/weapons/[id]` show the unmodded weapon. The builder comes in step 3.

## Weapon engine (V0.6, step 2)

- `calculateWeaponBuild(input, WeaponCatalog)` in `packages/build-engine/src/weapon.ts` is separate
  from `calculateBuild`; the Warframe code and its tests are unchanged. It reuses the configuration
  shape (`orokinReactor` means the Orokin Catalyst) and has its own `WEAPON_CALCULATION_VERSION`,
  so a weapon rule change never flags saved Warframe builds.
- `EQUIPMENT_KINDS` (`equipment.ts`) lists each kind's special slot, slot counts, arcane slots and
  capacity item. Weapon slots are `stance` (melee only), `exilus`, `mod-1`…`mod-8` and `arcane-1`;
  `WeaponSlotKind` is its own type so the Warframe `SlotKind` stays as it is.
- Checks: the mod fits the weapon (`weaponModFits`), Conclave mods, stances only in the stance
  slot, Exilus mods need `isUtility`, ranks, duplicates by family plus the wiki's
  `incompatibleModIds`, capacity (weapon max rank, doubled by a Catalyst, plus the stance's bonus),
  Forma (no Umbra on primaries) and the arcane (`weaponArcaneFits`).
- `weapon-effects.ts` reads whole effect lines, like the Warframe parser. Bow-only doubling
  ("x2 for Bows") is applied by weapon type; anything else is listed as not counted with a reason.
- `weapon-damage.ts` follows the wiki's Damage/Calculation: physical mods scale their own type,
  elements add a share of base damage and pair in slot order (the weapon's own element last unless
  a mod of the same element is fitted), every type is rounded to 1/32 of the base, then damage mods
  multiply. The arsenal's total line is kept separately because the game doesn't round it.
- Damage numbers (average shot, burst and sustained damage per second, status per second) carry
  `DAMAGE_CONDITIONS` ("No enemies, armour or conditions"). Melee damage per second is null until
  the melee builder adds combos.
- Each weapon rule is in `RULES` with its wiki page and status; the charge-weapon fire rate is
  "conflicting" because two wiki pages disagree, and rank-40 capacity, stance mismatch and magazine
  rounding are "unverified".

## Weapon builder (V0.6, steps 3 to 7)

- `/builder/weapon/[id]` (primary, secondary and melee weapons) renders
  `components/weapon-builder/WeaponEditor`. It has its own zustand store (`stores/weaponEditor.ts`)
  and context, and reuses the Warframe editor's slot styling, cards (`ModCardFace` and
  `ArcaneCardFace` take an art folder), drag hooks and the capacity, validation and coverage
  panels, which now accept any result with the fields they show.
- **Saved builds have kinds.** A weapon build stores `kind` (primary, secondary, melee) and `itemId`
  instead of `warframeId`, and no shards. A build without `kind` is a Warframe build, so older
  builds need no migration. `buildKind` and `buildItemId` in shared read either shape.
- The rules accept either shape and keep `kind`, `itemId`, `warframeId`, `basedOn` and `remix`
  fixed on update (a build never changes kind or source).
- `getMyBuild` still returns Warframe builds only (the Warframe editor loads with it).
  `listAllMyBuilds` and `getMySavedBuild` return any kind; "My builds" filters by kind, and
  `/builds/[id]` opens a build in the right builder.
- **Sharing** (step 7): `PublishedBuildSchema` is a union. Every copy written since step 7 has
  `kind`; a Warframe copy has `warframeId` and a Warframe goal, a weapon copy `itemId` and a
  weapon goal (`goalsFor(kind)`, `GOAL_LABELS`). The rules check the pair and that `kind`, the
  item and everything else match the saved build. Copies shared earlier have no `kind`: the
  schema reads them as Warframe builds, and the daily job (`lib/communityStats/job.ts`) adds
  `kind: "warframe"` with the admin SDK so `where("kind", ...)` finds them. Use
  `publishedKind`/`publishedItemId` (shared) and `builderPath`/`itemPagePath`/`artFolderFor`
  (`features/community/items.ts`) rather than reading `warframeId`.
- The shared page, cards and compare calculate weapon builds with `weaponEngineCatalog`
  (`lib/engineCatalog.ts`, server only). `features/compare/WeaponComparison.tsx` reuses the
  numbers table (`RowsTable`) and item lists (`Items`) of the Warframe comparison;
  `compareWeaponItems` lines up mods and arcanes. Compare only pairs builds of the same kind.
- Remixes: the weapon store's `startRemix` and `WeaponRemixLoader` (`?remix=`) work like the
  Warframe ones; `createWeaponBuild` takes `basedOn` and `remix`.
- Player counts: `countPlayerWeaponBuilds` (engine `community.ts`) counts mods (never the Riven)
  and arcanes per weapon and goal, stored as `communityStats/weapon_{weaponId}` and served by
  `/api/player-stats/weapon/[weaponId]`. `makeWeaponBuilds` takes `players` and uses it only
  when `ready`, like the Warframe maker.
- **Melee** takes a `comboMultiplier` (1 to 12) in the engine input. It's an editor view setting,
  not part of the saved build. `result.melee` holds the heavy attack, slams, slide and
  follow-through; guns get `null`. Heavy attack damage is the arsenal damage before damage mods ×
  (1 + damage + heavy-only damage) × the class multiplier (the data's heavy attack ÷ base damage)
  × the combo.
- **Rivens** (step 5) live in `configuration.riven` (polarity, rank, capacity cost, traits) and a
  slot holds them with the mod id `riven`. Only weapon builds may have one (the rules refuse it on
  Warframe builds and check its shape; the engine checks the traits). The trait table and ranges
  are in `build-engine/src/riven.ts`. Clearing a Riven removes the key, since Firestore refuses
  `undefined`.
- Weapon builds store `WEAPON_CALCULATION_VERSION`, so the loader's "older rules" notice compares
  against the weapon rules.
- **Weapon scores and maker** (step 6): `weapon-score.ts` has `WEAPON_GOAL_RULES` (sustained,
  burst, critical, status, comfort; one table for guns, one for melee). Each part compares the
  build with the unmodded weapon (`weaponBaseline`), and melee scores use `SCORE_COMBO` (5×).
  `weapon-generate.ts` (`makeWeaponBuilds`) reuses `arrangeMods` from the Warframe maker with
  the stance slot treated as an aura slot, ranks builds by the unrounded score, and treats the
  player's Riven as a candidate mod. `WEAPON_ARCANE_PICKS` are this site's arcane choices.
- `playerMods` (`variants.ts`) is the one rule for which listed mods a player can have: standard
  mods, other copies only when no standard mod has the name, minus `NOT_IN_GAME_MOD_IDS`. Both
  makers and both builder pages use it.
- Typed requests (`lib/buildRequest`) also read `weapon`, `weaponGoal` and `noPrimed`. A request
  naming a weapon or weapon goal, or typed in a weapon's builder without naming a Warframe, is a
  weapon request; its mod names are matched against weapon mods. `isWeaponRequest` and
  `builderPathFor` live in the browser's `services/buildRequest.ts`, since `handle.ts` is
  server-only.

## Companions (V0.6, step 8)

- Data release v5 adds `companions.json` and `companion-mods.json`. A companion has a `class`
  (`robotic` or `beast`), its wiki `type` and `compatibilityTags`, rank 0 stats, pre-installed
  polarities and, for a beast, its claws' `weaponId`. A companion mod's `compatibility` is
  `{kind: "rule", companionIds, anyOfTags}`; `companionModFits` in shared decides, and
  `isPrecept` marks precepts.
- Sentinel weapons and beast claws are ordinary weapons with `companion: "robotic" | "beast"`.
  Claw mods and postures need the `BEAST_WEAPON` tag; every other melee mod excludes it.
- `calculateCompanionBuild(input, CompanionCatalog)` in `packages/build-engine/src/companion.ts`
  has its own `COMPANION_CALCULATION_VERSION`. It checks slots, fit, duplicates and the wiki's
  incompatible pairs, capacity (30, 60 with a Reactor) and Forma (no Umbra), adds Health, Shield
  and Armor bonuses to the rank 30 stats, and lists precepts by slot. Link mods are listed as not
  counted. `equipment.ts` holds the companion weapon rules the weapon engine uses: no Exilus or
  arcane slots (`hasExilusSlot`, `weaponArcaneSlots`), a posture slot only on claws
  (`hasStanceSlot`) and the claws' built-in Catalyst (`hasBuiltInCatalyst`). The weapon maker
  works unchanged; it finds no arcane slot to fill.
- `/companions` lists sentinels and beasts; `/builder/companion/[id]` is a simpler editor than the
  weapon one (click to equip, no drag and drop) with its own store, `stores/companionEditor.ts`.
- Saved companion builds are `{kind: "companion", itemId}` with `SavedCompanionBuildSchema`.
  `firestore.rules` accepts them with no shards, arcanes, Riven or `basedOn`, and the published
  rules don't take the kind, so they can't be shared yet.

## MOAs and Hounds (V0.6, step 9)

- Data release v6 adds `companion-parts.json`. A MOA or Hound is a companion whose `modular` is
  `"moa"` or `"hound"`: its entry is the Model, and `MODULAR_COMPANION_PARTS` in shared says which
  other parts it needs. A part has a `statBonus` (as built), a Hound Core's `baseStats`, an extra
  `polarity` and the `preceptModId` it comes with. Precepts that limit each other share an
  `exclusiveGroup`, with limits in `COMPANION_EXCLUSIVE_GROUP_LIMITS`.
- A companion configuration may carry `modular: {gilded, core, gyro, bracket, stabilizer}` (part
  ids). `calculateCompanionBuild` checks the parts (`MISSING_PART`, `WRONG_PART`, `UNKNOWN_PART`,
  `NOT_MODULAR`), takes a Hound's base from its Core, adds part bonuses (doubled when gilded) to
  mod bonuses, puts the extra polarity in the fifth slot, refuses Forma when ungilded
  (`NOT_GILDED`) and counts exclusive precepts (`PRECEPT_LIMIT`). `CompanionCatalog` now includes
  `companionParts`; `COMPANION_CALCULATION_VERSION` is 0.2.0. Unknown or wrong parts block saving.
- `firestore.rules` checks `configuration.modular`'s shape and keeps it off Warframe and weapon
  builds.

## Companion build maker (V0.6, step 10)

- `companion-generate.ts` in the engine. `scoreCompanionResult` scores a calculated companion
  build for `survival` or `support`: effective health (Health × (1 + Armor ÷ 300) + Shields)
  as a multiple of the companion with no mods or parts, plus points for the mods in
  `COMPANION_PICKS`, this site's own table of what precepts and other uncounted mods are worth
  for each goal.
- `makeCompanionBuilds` works like `makeWeaponBuilds`: it adds and swaps mods while the score
  rises, fills spare slots with effective health and then the other goal's picks, arranges them
  with the shared `arrangeMods` (Forma only when gilded), and tries three Forma limits. With
  `chooseParts` it tries every MOA or Hound part combination with the chosen mods. It then moves
  the scoring precepts to the first precept slots. Every build is checked with
  `calculateCompanionBuild`.
- The web app's `CompanionScorePanel` shows the score and the maker; `applyConfiguration` in the
  companion store puts a made build in, and Undo puts the old one back.

## Loadouts (V0.6, step 11)

- `packages/shared/src/schemas/loadout.ts`: `LOADOUT_SLOTS` (warframe, primary, secondary, melee,
  companion, companionWeapon), `LoadoutSchema` (a name and a saved build id per slot) and
  `PublishedLoadoutSchema` (a name and a copy of each build: kind, item, name, versions,
  configuration).
- `/loadouts/{id}` is private like `/builds`. Loadouts point at builds, so a build's changes show
  in every loadout; a slot whose build was deleted shows "Missing". Deleting a loadout keeps its
  builds and deletes its shared copy in the same batch.
- Sharing (`services/loadouts.ts` `shareLoadout`) reads each build back, refuses missing builds
  and drafts, and writes `/publishedLoadouts/{loadoutId}` together with `activity.publishedAt`, as
  publishing a build does. The rules check each copy against the saved build. They allow at most
  ten document reads in one write: six builds, the profile, the player's block and the activity
  document. A loadout's own block doesn't fit, so moderators block the player.
- `features/loadouts/fits.ts` decides which builds fit a slot. Weapons only companions use
  (`weapon.companion` set) go in the companion weapon slot, never the primary, secondary or melee slot.
- `/community/loadouts/[id]` reads the shared copy as a signed-out visitor
  (`services/publishedLoadout.ts`) and recalculates each piece with the current data, like a shared
  build. It's never indexed.

## Loadouts working together (V0.6, step 12)

- `packages/build-engine/src/loadout.ts` `summarizeLoadout` recalculates each weapon with and
  without the Warframe's aura (`WeaponEngineInput.aura`, rule `auraWeaponBonus`;
  `auraWeaponEffects` narrows an aura to what it does for one weapon) and writes notes. Each note
  has an id, a sentence and its reason; they're notes, not scores. The thresholds are this site's
  own: `LEAN_THRESHOLD` (25%) and `DAMAGE_SHARE` (5%).
- The game data is too big for the browser, so the summary is worked out on the server:
  `POST /api/loadout-summary` takes each piece's kind, item and mods (`LoadoutSummaryRequestSchema`)
  and calls `lib/loadoutSummary.ts`. The editor (`LoadoutTogether.tsx`, `useLoadoutSummary`) sends
  the chosen builds 300 ms after the last change; the shared page calls it directly. Both show
  `LoadoutSummaryPanel.tsx`.
- `packages/build-engine/src/loadout-generate.ts` `makeLoadout` maps a loadout goal
  (`LOADOUT_GOALS` in shared) to a Warframe, weapon and companion goal (`LOADOUT_GOAL_PLANS`, with a
  reason per piece) and runs `makeBuilds`, `makeWeaponBuilds` and `makeCompanionBuilds` once each,
  keeping each maker's best build within the Forma limit. Arcanes are filled, Archon Shards left
  empty. `POST /api/make-loadout` (`lib/makeLoadout.ts`) runs it and adds mod names; nothing is
  saved there. `/loadouts/make` (`MakeLoadout.tsx`) shows the pieces, then saves each build with the
  usual `createBuild` services and a loadout pointing at them.
- `POST /api/loadout-request` (`lib/buildRequest/loadoutRequest.ts`) reads a typed loadout request
  with Workers AI into names and a goal, under the same sign-in and limits as typed build requests
  (`spendAi(request, "request")`). Names are matched to the game data; each weapon goes in the slot
  its data says, not where the AI put it. Tests use the word-matching stand-in (`AI_FAKE=1`).
- `/loadouts/compare?a=…&b=…` (`CompareLoadouts.tsx`) reads two of the player's loadouts in the
  browser, shows each slot side by side, each weapon's damage with its own loadout's aura, and both
  loadouts' notes.

## Archwing (V0.6, step 13)

- Data release v7 adds `archwings.json` (5) and `archwing-mods.json` (15). An Archwing has
  `baseStats` (rank 0, from WFCD), `rank30Stats` (health, shield and energy: rank 0 plus the
  Update 34 gains written in `normalize/archwings.ts`), polarities and abilities. An Archwing
  mod's `compatibility` is `{kind: "rule", archwingIds}` (null for every Archwing);
  `archwingModFits` in shared decides.
- Arch-guns and arch-melee are weapons with `slot: "arch-gun" | "arch-melee"`. An arch-gun's
  `atmosphere` holds its heavy weapon class, stats and attacks; `asHeavyWeapon` in the engine
  swaps them in when `WeaponEngineInput.heavyWeapon` is set (rule `heavyWeaponStats`). Arch slots
  have 8 mod slots, no Exilus, no arcanes and no Riven (`isArchSlot`, `isMeleeSlot` in shared).
- `calculateArchwingBuild(input, ArchwingCatalog)` in `packages/build-engine/src/archwing.ts`:
  8 slots, capacity 30 (60 with the Reactor), duplicates by mod family, and the stats health,
  shields, armour, energy, flight speed and the four ability stats as base × (1 + bonus). Effects
  it can't count are listed as not calculated. `archwing-generate.ts` scores survival, abilities
  and speed and makes builds like the companion maker. `ARCHWING_CALCULATION_VERSION` is 0.1.0;
  `WEAPON_CALCULATION_VERSION` became 0.3.0 for the arch slots.
- `/archwings` lists Archwings, arch-guns and arch-melee; `/builder/archwing/[id]` is a click-to-
  equip editor like the companion one, with its own store, `stores/archwingEditor.ts`. Saved
  Archwing builds are `{kind: "archwing", itemId}` (`SavedArchwingBuildSchema`). The weapon
  builder's "Numbers for" choice (a view setting, not saved) shows an arch-gun as a heavy weapon.
- Loadouts gain `heavyWeapon`, `archwing`, `archGun` and `archMelee` (`LOADOUT_MORE_SLOTS`). The
  heavy weapon slot takes an arch-gun build and calculates it with `heavyWeapon: true`. A shared
  loadout keeps the first six pieces (`LOADOUT_MAIN_SLOTS`) in `publishedLoadouts/{id}` and the
  other four in `publishedLoadouts/{id}/more/pieces`, written in the same batch; the rules check
  that one with `getAfter` on the loadout, so each write reads at most ten documents.
  `getSharedLoadout` merges the two.

## Necramechs (V0.6, step 14)

- Data release v8 adds `necramechs.json` (2) and `necramech-mods.json` (28). Necramechs
  (`MechSuits` in WFCD's `Warframes.json`) are no longer dropped as Warframes;
  `normalize/necramechs.ts` gives them the Archwing shape (`NecramechSchema = ArchwingSchema`),
  with `rank30Stats` holding the max rank values (rank 0 plus the Update 34 gains).
  `normalizeArchwingMods` takes the mod kind, so Necramech mods reuse it; their compatibility is
  `{kind: "rule", archwingIds: null}` (every Necramech).
- `packages/build-engine/src/archwing.ts` is now the vehicle core: `VEHICLES` holds each kind's
  slots, capacity, rank, speed label, rules and calculation version (Archwing 8 slots and 30
  capacity; Necramech 12 slots and 40, rank 40). `calculateVehicleBuild(kind, …)`,
  `createVehicleConfiguration`, `vehicleSlotProblem` and `makeVehicleBuilds` take the kind; the
  Archwing and Necramech functions wrap them. The speed stat is `speed` (flight speed for an
  Archwing, sprint speed for a Necramech). `NECRAMECH_CALCULATION_VERSION` is 0.1.0, with rules
  `necramechSlots`, `necramechStats` and `necramechAbilityStats`.
- The Archwing builder components take a `kind` (`VEHICLE_UI` in `ArchwingEditorContext.tsx`
  holds labels, art folders and paths); `/builder/necramech/[id]` uses them with arch-guns only.
  `/archwings` lists Necramechs too. Saved Necramech builds are `{kind: "necramech", itemId}`,
  saved through the Archwing services, and the rules treat them like Archwing builds.
- Loadouts gain `necramech`, in `LOADOUT_MORE_SLOTS`: `more/pieces` now reads up to five builds
  plus the loadout, so a share batch reads at most 16 documents. The engine notes a Necramech
  without a heavy weapon (`necramech-without-gun`), and the loadout maker gives the Necramech
  the abilities goal when the Archwing's is abilities, survival otherwise.

## Kitguns and Zaws (V0.6, step 15)

- Data release v9 adds 34 weapons and `weapon-parts.json` (56). The part stats are hand-written
  in `data-pipeline/src/authored/modular-weapons.ts`; `normalize/modular-weapons.ts` turns them
  into weapons and parts. A Kitgun is one weapon per Chamber and slot (`catchmoon-secondary`), a
  Zaw one per Strike and hand (`balla-dagger`); their `source.uniqueName` is the game's name plus
  `#slot` or `#hands`, so two weapons never share one (the image importer strips the suffix). Zaw
  Strikes in `Melee.json` are read as parts, not weapons. `buildCatalog` takes
  `modularWeapons: false` for synthetic fixtures.
- `WeaponSchema.modular` holds what the parts change: a Kitgun's per-grip damage, fire rate and
  beam range, magazine per loader tier and the Chamber's crit and status; a Zaw's Strike stats,
  hand and two-handed damage factor; and the default parts. The weapon's own `stats` are those
  with the default parts, so the catalog, mod fitting and the weapon page need no changes.
  `modularStats` (in `packages/shared/src/modular.ts`) does the sums; `weaponPartFits` checks a
  part against a weapon (kind, slot for Kitgun grips, hand for Zaw grips).
- Build configurations gain `weaponParts: {gilded, grip, loader?, link?}`, which
  `createWeaponConfiguration` fills with the defaults. `assembleModularWeapon` swaps in the
  parts' stats before anything else; a missing, unknown or wrong part is an error and falls back
  to the default. `WeaponCatalog` gains `weaponParts`. A modular weapon has a second arcane slot,
  `arcane-modular`, for arcanes with `modular` set (Kitgun or Zaw arcanes, which the usual slot
  refuses); it and Forma need a gilded weapon (rules `modularWeaponParts`,
  `modularWeaponGilding`). `WEAPON_CALCULATION_VERSION` is 0.4.0. The maker keeps the chosen
  parts and fills the second slot from `MODULAR_ARCANE_PICKS`.
- The weapon builder gets a Parts panel (`WeaponPartsPanel.tsx`) and store actions `choosePart`
  and `toggleGilded`; clearing a build keeps its parts. `/weapons` has a Kitgun & Zaw filter.
  Rules accept `configuration.weaponParts` (validated by `validWeaponParts`) on primary,
  secondary and melee builds only; shared builds copy the saved configuration as before.
- `pnpm data:images` now downloads into `apps/web/public/game.next` and replaces the art folder
  only when every download worked, so a network error no longer leaves it half empty.

## K-Drives (V0.6, step 16)

- Data release v10 adds `kdrives.json` (5), `kdrive-parts.json` (15) and `kdrive-mods.json` (23).
  WFCD's `Misc.json` is now in the pinned snapshot: its 20 "K-Drive Component" records are read by
  `normalize/kdrives.ts`, which tells the part by its internal name's last word (Deck is the
  board, Front the nose, Engine the reactor, Jet the jet). Each board becomes a K-Drive
  (`KDriveSchema`) with the same hand-written `baseStats` (speed, boost speed, jump height, jump
  charge time); the other parts become `KDrivePartSchema` records, shown for reference and never
  saved. K-Drive mods go through `normalizeArchwingMods` with `KDRIVE_MODS`.
- The vehicle core gains a third kind, `"k-drive"` (8 slots, 30 capacity, rank 30). Each
  `VehicleSpec` now lists its stats, how to read their base values (`baseOf`) and which mod
  effects change which stat, so a K-Drive shows movement stats only, with jump charge time in
  seconds (`VEHICLE_STAT_UNITS`). New effect patterns read "K-Drive Speed", "K-Drive Boost
  Speed", "K-Drive Jump Height" and "Jump Charge Time". `ScoredVehicleKind` leaves K-Drives out
  of goal scores and the maker. `KDRIVE_CALCULATION_VERSION` is 0.1.0, with rules `kdriveSlots`
  and `kdriveStats`.
- `/builder/k-drive/[id]` uses the Archwing builder with `kind="k-drive"`: no abilities, arch
  weapons or score panel, and a Parts panel listing the noses, reactors and jets. `/archwings`
  lists K-Drives. Saved K-Drive builds are `{kind: "k-drive", itemId}`, saved through the vehicle
  services; the rules treat them like Archwing builds.
- Loadouts gain `kdrive`, in `LOADOUT_MORE_SLOTS`: `more/pieces` now reads up to six builds plus
  the loadout, so a share batch reads at most 17 of the 20 documents rules allow. The loadout
  maker offers no K-Drive (`makerItems` leaves it empty, and the form hides empty slots).

## Operator and Amps (V0.6, step 17)

- Data release v11 adds `amp-parts.json` (24: 7 prisms, 7 scaffolds, 7 braces and the Mote Amp's
  three parts), `operator-arcanes.json` (36: 13 Amp and 23 Operator arcanes, `equips` telling
  which) and `focus-schools.json` (5 schools, 105 nodes). `normalize/operator.ts` reads Amp parts
  from `Misc.json` (type "Amp"; the part kind comes from the Barrel, Chassis or Grip folder),
  arcanes from `Arcanes.json` ("Operator Arcane", "Amp Arcane") and Focus nodes from `Mods.json`
  (type "Focus Way", grouped by folder into waybound, passive, ability and tauron). Part stats are
  written by hand in `authored/amps.ts`; a part without them fails the build. `checkOperator`
  checks each part kind, the Mote Amp, both arcane kinds and the five schools.
- `build-engine/src/amp.ts` is separate from the mod engine: an Amp has no mods. `calculateAmpBuild`
  checks the parts (a scaffold and brace that fit the prism; the Mote Amp's own parts only), the
  Focus school and four arcane slots (two Amp, two Operator), then works out Amp energy (brace,
  then Madurai's +40% energy and +60% recharge) and, for each fire, crit and status with the
  brace, shots a second, energy a shot, damage while firing and over time (firing time against
  recharge delay and refill). Amp arcanes are read from their rank text (crit, status, crit
  damage, fire rate, energy, efficiency, damage, Void conversion); Operator arcanes are listed
  as text. Rules `ampParts` and `ampEnergy` are verified, `ampDamage` and `ampArcanes` not.
  `AMP_CALCULATION_VERSION` is 0.1.0.
- `makeAmpBuilds` tries every scaffold, brace and pair of Amp arcanes at max rank (Void
  conversions left out, since there are no enemies) for a prism, keeping the build's Focus
  school and Operator arcanes, and ranks them by damage while firing or over time, for the
  prism's fire, the scaffold's or both.
- `/operator` lists the prisms, the strongest Amps and the Focus schools; `/builder/amp/[id]` is
  `AmpEditor` (a client component with its own save controls and maker). Saved Amp builds are
  `{kind: "amp", itemId: <prism>}` with `configuration.amp` (`scaffold`, `brace`,
  `focusSchool`); the rules allow `amp` only on Amp builds, with no Riven, credit or sharing alone.
- Loadouts gain `operator` ("Operator and Amp"), in `LOADOUT_MORE_SLOTS`: `more/pieces` now reads
  up to seven builds plus the loadout, so a share batch reads at most 18 of the 20 documents
  rules allow. A shared loadout shows the Amp's parts, school, arcanes and damage. The loadout
  maker skips it.

## Railjack (V0.6, step 18)

- Data release v12 adds `railjacks.json` (the one Railjack), `railjack-components.json` (52:
  Shield Arrays, Engines, Plating and Reactors from the three houses at Mk I to III, plus Sigma's
  Mk 0), `railjack-armaments.json` (154: 141 turrets, 12 ordnance and the Tunguska Cannon) and
  `plexus-mods.json` (49: 25 integrated, 5 aura, 9 battle and 10 tactical). `normalize/railjack.ts`
  reads turrets from `Railjack.json` (names tidied, house, Mk and family read from the name),
  ordnance and the Tunguska Cannon from the wiki's Railjack weapons module, and Plexus mods from
  `Mods.json`, grouped by folder (Abilities are battle, Tactical tactical, a negative drain an
  aura, the rest integrated). The Railjack's base stats, the component ranges and which battle and
  tactical mods are Defensive, Offensive and Super are written by hand in `authored/railjack.ts`.
  `checkRailjack` checks every component kind at every Mk, the armament slots and the mod groups.
  Release art adds the `railjacks`, `plexus-mods` and `railjack-armaments` folders (ordnance and
  the Tunguska Cannon have none).
- `build-engine/src/railjack.ts` is separate from the mod engine. The Plexus has 8 integrated
  slots, an aura and three battle and three tactical slots (one each Defensive, Offensive, Super),
  60 capacity at rank 30 with its reactor, and Vazarin, Madurai and Naramon on the first three
  slots. `calculateRailjackBuild` checks mods (slot group, ranks, duplicates, Forma, capacity),
  components (kind, and typed values within the part's range, with a little room for rounding)
  and armaments (a turret for the pilot and side turrets, ordnance), then works out hull and armor,
  effective hull (hull × (1 + armor ÷ 300)), shields and recharge, speed and boost, Forge
  capacity, the Reactor's ability stats and each armament's average hit and turret damage a
  second. Only plain `+n% Stat` lines count; mods with a condition are listed as text. Rules
  `railjackSlots` and `railjackComponents` are verified, `railjackMods` and `railjackArmaments`
  not, and `railjackStats` conflicting (the wiki gives boost as both ×1.25 and ×1.3).
  `RAILJACK_CALCULATION_VERSION` is 0.1.0.
- `/builder/railjack/railjack` is `RailjackEditor` (a client component with its own save
  controls). Saved Railjack builds are `{kind: "railjack", itemId: "railjack"}` with
  `configuration.railjack` (`components`: four `{componentId, values}`; `armaments`: pilot,
  gunner and ordnance ids or null); the rules allow it only on Railjack builds, with no arcanes,
  Riven, credit or sharing alone.
- No build maker: most Plexus mods only work under a condition and each component rolls its own
  stats, so a score would mostly measure our guesses. The builder says so.
- Loadouts gain `railjack`, in `LOADOUT_MORE_SLOTS`: `more/pieces` now reads up to eight builds
  plus the loadout, so a share batch reads at most 19 of the 20 documents rules allow. To stay
  under the rules' 1,000-expression limit with eight full pieces, `copiesLoadoutPiece` checks
  the key count and reads every field instead of also listing the allowed keys. A shared loadout
  shows the Railjack's mods, components and armaments. The loadout maker skips it.

## Engine coverage

Effect coverage is reported on two axes instead of one: `implementation`
(implemented / partial / not_implemented) and `verification` (verified / unverified). That way
"we have code for it" and "we checked it against the game" are never mixed up. Each entry also
carries its source (mod, arcane or shard), slot and the exact source text, which the builder's "Effect coverage" panel lists.

## Saved builds (Milestone E)

The app runs on free tiers with no credit card, so there are no Cloud Functions (they need Firebase's
paid Blaze plan). The first version of Milestone E used callable functions (`saveBuild`,
`updateBuild`, `deleteBuild`, see commit `fa415bc`); they were replaced with direct writes.

```
Builder (browser)
  1. build engine: block corrupt configs (unknown ids, bad ranks/polarities)
  2. Zod: SaveBuildRequestSchema (strict)
  3. setDoc / updateDoc / deleteDoc ──▶ Firestore
                                           firestore.rules:
                                           - signed in, ownerId == auth.uid
                                           - exact field set, types, size limits
                                           - visibility == "private"
                                           - createdAt/updatedAt == server time
                                           - id, owner, Warframe, createdAt immutable
```

- **Rules are the backend.** The client can't forge an owner, publish a build, add fields, fake
  timestamps or touch another user's builds; 22 rules tests cover these cases.
- **What rules can't do:** run the engine, or count builds. The engine check runs in the browser
  before saving (`blockingSaveErrors`), so tampering only affects the tamperer's own private builds.
  There's no per-user build limit; on Spark the worst case is the daily quota pausing writes,
  never a bill. Shared builds are recalculated for every visitor instead; see "Shared builds".
- **Drafts.** Gameplay problems (over capacity, a variant clash) are saved with
  `validation.valid = false`; the summary is computed client-side.
- **No probing.** Reading a missing build and someone else's build both fail with
  `permission-denied`.
- **Timestamps** are Firestore server timestamps; the app model converts them to milliseconds.
- **Versioning.** Each save stamps `gameDataVersion`, `schemaVersion` and `calculationVersion`.
  Opening an older build shows a notice; saving explicitly migrates it to the current release.
- **Routes.** `/builds` lists your builds; `/builder/[warframe]?build=[id]` edits one;
  `/builds/[id]` resolves the Warframe and redirects there.
- **Pages stay in memory.** With Cache Components, Next hides recently visited pages instead of
  unmounting them, so their state comes back. The editor starts a new build when it's reopened
  without `?build=` while holding a saved one, and drops a saved build when its owner signs out. The
  sign-in form clears itself on leaving, and My builds is keyed by account. New stateful pages need
  the same care; `tests/e2e` covers these cases.

## Shared builds (V0.2, part 1)

Sharing copies a saved build to `published/<same id>`, so later edits stay private until the author
updates the shared copy. `/community/[id]` reads that copy on the server, as a signed-out visitor
(`lib/firebase/server.ts`, no secret key), and runs the build engine on it.

- **Nothing calculated is trusted.** The page shows the engine's own stats, capacity, Forma count and
  problems. A tampered build would show its problems, not fake numbers. `formaCount` in the document
  is the author's claim, meant for filtering lists.
- **The rules require** a verified email, a public name, no block, and a copy identical to the
  author's own saved build with `validation.valid`. That flag comes from the author's browser.
- **Waits without a backend.** Publishing and reporting must stamp `activity/{uid}` in the same
  batch, and the rules refuse a stamp less than 15 seconds after the last. Names change once a minute.
- **Unique names.** `usernames/{name in lower case}` and `profiles/{uid}` change in one batch, and the
  rules check each against the other, so a player holds exactly one name. Builds store only the
  author's id, so a new name shows everywhere. Players set and change it on `/profile`.
- **Reports** are named `<build>_<reporter>`, which allows one per player per build.
- Goals, content types, report reasons and reserved names are in `packages/shared` and repeated in
  `firestore.rules`; a rules test fails if they differ.
- An account verified in another tab keeps a stored sign-in token that says "unverified" for up to an
  hour, and the rules look at the token. `AuthProvider` renews it on the next page load.

## Browsing shared builds (V0.2, part 2)

`/community` and `/players/[name]` are rendered on the server from `services/publishedBuild.ts`. The
filters live in the address, so a search can be linked and the Back button works.

- **Pages of 24**, last updated first, starting after the last build's exact time (`?after=`). The
  rules refuse longer lists, and unlisted builds never appear in one.
- **Text search** uses `terms`: every beginning of every word in the build and Warframe names.
  Firestore can match one, so it gets the longest word and the server checks the rest within that
  page. Builds shared before search existed have no `terms` until their author updates them. The
  author's browser writes `terms`, so a wrong one can only bring up a build that can be reported.
- **Indexes** are one per filter and sort order, all starting with `visibility` and ending with
  `updatedAt` or `likeCount, updatedAt`. Firestore merges them for any combination of filters. A new
  filter needs two indexes.
- **Copying** saves a private build from the shared configuration. Copies of public builds keep
  `basedOn`, which never changes, and their shared page credits the original while it's public.

## Likes and moderation (V0.2, part 3)

- **Likes without a backend.** `likes/{build}_{player}` and `published.likeCount` change in one batch,
  and the rules check each against the other: the count moves by exactly one, and only with the
  player's own like. It takes a verified email, and authors can't like their own builds.
- **A like belongs to one sharing.** It stores the shared copy's `createdAt`. After unsharing and
  sharing again the count starts at 0, and old likes no longer match. Updates keep the likes.
- **Popular** sorts by `likeCount`, then `updatedAt`. Builds shared before likes existed have no
  `likeCount` and are missing from that order until they're liked or updated.
- **Moderators** are documents in `moderators/{uid}`, made only in the Firebase console. The rules check
  that document for every moderator action; the site only uses it to show the buttons.
- **Picks** are set by moderators and dropped by the author's next update, since they vouch for one
  version.
- Who can do what, and how: `docs/MODERATION.md`.

## Comments (V0.2, part 4)

- **Where.** `published/{build}/comments/{id}`, so the rules can check that the build is shared. Visitors
  can't read them otherwise. Stopping sharing hides them; sharing again brings them back.
- **Order.** Each comment stores `threadAt`, when its thread's first comment was written. Sorting by that,
  then by `createdAt`, gives whole threads in one query, 20 comments at a time. Replies go one level deep.
- **Loaded by the browser**, not the server, so search engines and link previews cost no reads.
- **No editing**, so nobody's reply ends up under a changed text. A deleted first comment shows as deleted
  while it has replies.
- **Writing** takes a verified email, a public name, no block and 15 seconds since the last one.
  **Deleting** is for the writer, the build's author and moderators.
- **Reports** work as for builds, with a `commentId`, and are named `<comment>_<reporter>`.

## Comparing builds (V0.3, part 1)

`/compare?a=…&b=…`. A shared build is its id; one of your own saved builds is `my.` and its id, because
the private and shared copies have the same id and can differ. So a link with only shared builds works
for everyone, and one with a saved build only for its owner.

- **Who does what.** The browser loads both builds, since only it can read the private ones, and passes
  them to a server function (`features/compare/actions.tsx`) that returns the finished comparison. The
  game data stays on the server. The function stores nothing and reads no account, and checks its input.
- **The comparison** is `compareBuilds` in the build engine. Items match wherever they're slotted.
- **Different Warframes** can be compared, except for Health, Shields, Energy and Armor: those are bonuses
  on a base value the game data lacks. Ability stats and Sprint Speed are complete numbers.
- The page marks which number is higher, and says that more isn't always better. It gives no verdict.

## Goal scores (V0.3, part 2)

`scoreBuild` in the build engine gives a build 0 to 100 for one of the community goals. `GOAL_RULES`
in `score.ts` is the whole rule set: the points each stat is worth per goal (100 in all) and the
amount that earns them all. Points grow in a straight line up to there, and more earns nothing extra.

- **The points and targets are our judgement**, not game data, and the panel says so. Tune them there.
- **Only calculated stats count.** Every goal names what it can't see, such as ability damage, and
  the panel counts the effects that were left out.
- **The build is scored, not the Warframe.** Base values and which stats its abilities use don't count.
- Health, Shields and Armor are one measure, so a build can be tough in its own way. Flat amounts
  count against a round, typical base, because rank 30 values aren't in the data.
- Scores are worked out when shown and never stored. They aren't on the community cards and can't
  be sorted by, because they aren't a ranking.

## "Why this mod?" (V0.3, part 3)

`explainItem` in the build engine (`explain.ts`) calculates the build twice, with and without the item in
one slot, and returns what differs: stats, energy cost, Max level, goal scores and capacity. The builder
shows it in the slot's panel (`WhyPanel.tsx`), for mods, arcanes and shards.

- **Nothing is written by hand.** The same rules that calculate the build explain it, so the two can't
  disagree, and new mods are covered as soon as they're in the data.
- **It's about this build.** The same mod can explain differently elsewhere. For example, Ability
  Efficiency adds nothing once energy costs are at their minimum.
- Effects that aren't calculated are listed in the game's own words, never left out or guessed.

## Suggestions (V0.3, part 4)

`suggestMods` in the build engine (`suggest.ts`) tries every mod that fits the Warframe, recalculates the
build each time, and keeps the ones that raise the chosen goal's score. No AI and no server: it runs in
the browser on every edit, in a few milliseconds. The builder lists the best three under the goal score, and up to eight on request.

- **Everything suggested works as it is:** right slot, enough capacity, no rule broken. Mods are tried at
  their highest rank with the polarities the build has. A better mod that doesn't fit is named separately.
- **Order:** an empty slot if there is one, or else a swap. Equipped mods can be ranked up.
- **It can't see everything**, so a mod with effects that aren't calculated is never replaced, and one with
  no calculated effects is never suggested. The panel says so.
- **One step at a time.** It finds the best next mod, not the best whole build.
- "Don't have it" hides a mod. The list is kept in the browser (`missingMods.ts`), not in the account.

## Build maker (V0.4, part 1)

`makeBuilds` in the build engine (`generate.ts`) makes whole builds for a goal. Like Suggestions it runs in
the browser with no AI, but only when the player presses "Make builds" (a few hundred milliseconds).

- **Aura first:** the one that adds the most points, then the most capacity. Auras that cost the player
  something the score can't see, like Power Donation ("You lose … Ability Strength"), are skipped.
- **Then mods, greedily:** it adds the mod that adds the most points until none does, then tries swapping
  each chosen mod for a better one, and repeats until nothing changes.
- **Spare slots:** slots the score has no use for get the mod that raises Max level most without
  lowering the score, so builds don't come back with empty slots they could fill.
- **Archon Shards (optional):** "Add shards" fills empty shard slots one at a time with the effect that
  raises the score most, then Max level. Only Crimson (Strength, Duration) and Azure (Health, Shields,
  Armor, Energy) effects change a score. Shards are also chosen before the mods and the mods made again
  around them, since a strength shard can free a mod slot; the better of the two is kept. Tauforged
  shards are only used when the player says they have them.
- **Arcanes (on by default):** every arcane works only when something happens in a mission, which isn't
  calculated, so `ARCANE_PICKS` holds two of this site's own picks per goal, each with a reason. They
  fill empty arcane slots, are labelled "not in the score", and don't change it.
- **Placement and Forma** (`arrangeMods`): mods go on slots of their polarity first, and each Forma goes
  where it saves the most capacity. Afterwards it uses the fewest Forma the same mods fit with.
- **Up to three builds:** the best within the limit, with about half the Forma, and with none. Builds with
  the same mods, or that are worse in every way than another, are dropped.
- Every build is checked by `calculateBuild`. Kept mods stay at their ranks, missing mods are left out,
  arcanes and shards the player equipped stay, and so does the Reactor. "Use this build" can be undone.
- **Per Warframe through players:** the score doesn't know which stats each Warframe's abilities use.
  Once a Warframe and goal has enough liked player builds (`communityStats`, counted daily), the
  maker follows what those builds reach and favours the mods they use, augments included, and
  their arcanes and shards. The shown score stays this site's. Until then, the same goal gives
  much the same mods on every Warframe. See `docs/plans/community-learning.md`.
- **Greedy, not exhaustive:** it finds a very good build, not provably the best one.

## Typed requests (V0.4, part 2)

A signed-in player can describe a build in their own words, on the builder start page
or in "Make a whole build". `POST /api/build-request` (`apps/web/src/lib/buildRequest/`)
sends the text to Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`, free plan)
with a strict JSON schema. The AI only fills in the build maker's settings: Warframe,
goal, most Forma, mods to include and mods to leave out, or says the message is off topic.
The answer is checked again on the server, and names are matched exactly to the game
data; anything that doesn't match is shown as "Not found", never guessed.

The player sees what the AI read, labelled "Read by AI", and nothing is made until they
press "Make builds with these". The builds come from `makeBuilds`, as without AI.

- **Limits** (`apps/web/src/lib/aiLimits.ts`, shared with questions): 10 requests per
  player per day, 10 seconds apart, and a daily cap for the whole site of 1,000 units,
  where a request is 1 and a question 2 (the free plan's 10,000 "neurons" are about
  1,250 requests). Counts are in `aiUsage`, which only the server can read or write.
  A request the AI fails to answer isn't counted.
- **Slow answers:** the server tries up to three times, 25 seconds each, starting none
  after 30 seconds; the page says it's still working after 6 seconds.
- **Secrets:** `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN`, server env only
  (`apps/web/src/lib/workersAi.ts`). Browser tests set `AI_FAKE=1`, a stand-in that
  never calls Cloudflare.

## Questions about a build (V0.4, part 3)

"Ask about this build" in the builder sends a signed-in player's question and the build
to `POST /api/build-question` (`apps/web/src/lib/buildQuestion/`). The server calculates
the build itself, never trusting numbers from the browser, and writes a facts sheet:
stats, capacity, Forma, max level, each equipped item with what it changes, and the
goal scores. The AI answers from that sheet alone.

- **Checked numbers:** every number in an answer must be in the sheet or the question
  (small counts up to 10 aside). If one isn't, the AI is asked again; if it still isn't,
  the answer is dropped and the question isn't counted.
- **Can't answer:** the AI says so when the sheet doesn't hold the answer (ability
  damage, for example) or the message isn't about the build.
- **Labelled:** answers say "Answered by AI", and warn when the build has changed since.
- **Limits:** 10 questions per player per day, separate from typed requests.

## Remixes (V0.5)

A remix is someone's shared build changed to fit a player's limits, keeping as much of it as
makes sense. Plan and details: `docs/plans/remix.md`.

- **Engine:** `remixBuild` (`packages/build-engine/src/remix.ts`) reuses the build maker's search
  (`searchFor` and `makeAt` in `generate.ts`), starting from the original's mods. Each original mod
  kept is worth `KEEP_POINTS` while choosing, never in the shown score. It returns up to three
  remixes ("Closest to the original", "Best for the goal", "Fewer Forma"), each with `changes`
  (removed with a reason, added with the goal points it adds) and numbers before and after.
- **Opening:** the Remix button on a shared page opens `/builder/{warframe}?remix={id}`.
  `RemixLoader` reads the published copy in the browser and starts an unsaved build from it
  (`remix` in the editor store). Arcanes, shards and the Reactor stay as the original has them.
- **Panel:** `RemixPanel`, above the build maker while remixing: goal, Forma limit, the original's
  mods to mark as missing (the shared missing-mods list), and the typed request box, which moves
  here from the build maker while remixing. Always remixes the original, not the edited copy.
  Runs in the browser; nothing is saved until the player saves.
- **Credit:** saving keeps `basedOn` (public originals only) and `remix: true`. Rules allow `remix`
  only with `basedOn`, never let it change, and let a shared copy carry it only if its saved build
  does. Shared remixes say "Remix of …" with a link to `/compare`.

## Max level

`survivableLevel` in the build engine (`level.ts`) gives one exact number: the highest enemy level at
which a build survives 30 hits in a row from a Corrupted Heavy Gunner, with no healing or abilities.

- **From the wiki:** the enemy damage curve, the enemy's damage, how armor and shields reduce damage,
  and what each Warframe gains by rank 30. Sources are in the file. **Our choice:** the enemy and the
  30 hits.
- **Add new Warframes to `OTHER_GAINS`** if they don't gain the usual 100 Health and 100 Shields by
  rank 30. The game data has rank 0 values only.
- It's about surviving. Weapons, abilities, healing, conditional damage reduction, damage types and
  shield gating aren't modelled, and the counter says what it leaves out.

## Signing up

Name, email, password twice, then a 6-digit code from the email. Firebase can only email links, so two
Next.js routes do the codes with `firebase-admin` (`lib/emailCode.ts`), and do nothing but mark the
caller's own address as verified. They and the password reset routes are the only code with full access
to the project.

- **Order.** The browser creates the account in Firebase Auth, so the password never reaches our server.
  The account is unverified until the code is entered, and unverified accounts can't share, like, report
  or hold a name. The name waits in the Auth profile and is claimed after verifying; if someone took it
  meanwhile, the player picks another.
- **Unfinished sign-ups** are asked for a code the next time they sign in. They can already save private
  builds.
- **Codes** are in `emailCodes/{uid}`, hashed, readable by no browser. They last 30 minutes and 5 wrong
  tries. An account gets one a minute and 5 a day, so guessing has about a 1 in 40,000 chance per day.
- **A code belongs to one address.** Changing the account's address after it's sent makes it useless.
- **Emulators** send nothing. The code goes to the log and to `testMail/{address}`, for the tests.

## Forgotten passwords

The email address, then a code from the email with the new password twice (`lib/passwordReset.ts`). It
works like the sign-up codes, except that the caller isn't signed in:

- **Answers never tell whether an address has an account.** Asking for a code always gets the same
  answer, before the work is done; a code that's wrong, expired, locked or for no account gets one
  refusal. So a failed email only shows in the Vercel log.
- **3 codes a day, not 5**, because a guessed one takes over the account: about a 1 in 67,000 chance per
  day. The other side: someone who keeps asking can use up a player's codes for the day.
- **Separate codes**, in `resetCodes/{uid}`, so a sign-up code can't change a password.
- The new password reaches our server, unlike at sign-up, and goes straight to Firebase. Other devices
  are signed out, within an hour.
- It doesn't verify the address. An unfinished sign-up still gets asked for its own code.
- A Google account gets a password too, and keeps Google sign-in.

## Security rules

| Path                              | Read                                        | Write                                           |
| --------------------------------- | ------------------------------------------- | ----------------------------------------------- |
| `system/gameDataCurrent`          | anyone                                      | nobody                                          |
| `users/{uid}`                     | that user                                   | nobody (reserved)                               |
| `builds/{id}`                     | owner (`ownerId`) only                      | owner only, strictly validated (see above)      |
| `published/{id}`                  | anyone with the id; lists only public ones  | author; likes by one; moderators pick/remove    |
| `loadouts/{id}`                   | owner (`ownerId`) only                      | owner only, strictly validated                  |
| `publishedLoadouts/{id}`          | anyone with the id; lists only the author's | author, copies of own valid builds; mods delete |
| `publishedLoadouts/*/more/pieces` | anyone with the id                          | author, with the loadout in one batch           |
| `profiles`, `usernames`           | anyone, by id                               | that user, verified, both together              |
| `activity/{uid}`                  | that user                                   | that user, timestamps only                      |
| `reports/{id}`                    | the reporter, moderators                    | create, verified; moderators close              |
| `published/*/comments`            | anyone, while the build is shared           | create, verified; writer, author, mods delete   |
| `likes/{id}`                      | that player                                 | that player, together with the count            |
| `moderators/{uid}`                | that user                                   | nobody (Firebase console)                       |
| `publishBlocks/{id}`              | moderators                                  | moderators                                      |
| `emailCodes/{uid}`                | nobody (server only)                        | nobody (server only)                            |
| `resetCodes/{uid}`                | nobody (server only)                        | nobody (server only)                            |
| anything else                     | denied                                      | denied                                          |
