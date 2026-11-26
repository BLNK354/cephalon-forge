# Architecture notes

The full product plan lives outside the repo (`Warframe_Build_Lab_Master_Plan.md`, written under the
provisional name "Warframe Build Lab"). This file records the decisions actually made in the code.

## Decisions

| Topic             | Decision                                                                     |
| ----------------- | ---------------------------------------------------------------------------- |
| Name              | Cephalon Forge ("Tenno Forge" was already used by several Warframe tools)    |
| Package manager   | pnpm workspaces                                                              |
| Auth methods      | Google + email/password (Milestone E)                                        |
| Frontend          | Next.js 16 App Router, React 19, Tailwind 4                                  |
| TypeScript        | 6.0 (TS 7 isn't supported by typescript-eslint yet)                          |
| Linting           | ESLint 10 flat config (root for packages, Next config for the web app)       |
| Validation        | Zod 4                                                                        |
| Tests             | Vitest; rules tests with `@firebase/rules-unit-testing` on the emulator      |
| Functions runtime | Node.js 24, bundled with esbuild so workspace packages don't need publishing |
| Local project id  | `demo-cephalon-forge` (emulator-only, needs no real Firebase project)        |

## Boundaries

- **`packages/build-engine`** never imports React, browser APIs, Firebase or AI code. Its tsconfig
  excludes DOM types to enforce this.
- **`packages/shared`** holds the contracts (Zod schemas) used by web, functions and engine.
- **Writes to user data go through Cloud Functions.** Firestore rules deny all client writes. The
  Admin SDK bypasses rules, so every function must check auth, ownership and input itself.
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
  catalog pages are fully static. Moving releases to Firebase Storage is possible later without
  changing the loader's API.

## Versioning

Every saved build records `gameDataVersion`, `schemaVersion` (`SCHEMA_VERSION` in shared) and
`calculationVersion` (`CALCULATION_VERSION` in the engine).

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
- `CALCULATION_VERSION` is `0.2.0`.

## Engine coverage

Effect coverage is reported on two axes instead of one: `implementation`
(implemented / partial / not_implemented) and `verification` (verified / unverified). That way
"we have code for it" and "we checked it against the game" are never mixed up. Each entry also
carries the mod, slot and the exact source text, which the builder's "Effect coverage" panel lists.

## Saved builds (Milestone E)

```
Builder (browser) ──httpsCallable──▶ saveBuild / updateBuild / deleteBuild (Cloud Functions)
      │                                  │ 1. require auth          4. engine re-validates
      │                                  │ 2. strict Zod schema     5. owner check in a transaction
      │                                  │ 3. data release current  6. write via Admin SDK
      └──Firestore read (rules: owner only)──▶ builds/{id}
```

- **Writes only through functions.** Rules deny every client write. The client can't set `ownerId`,
  `visibility`, versions or timestamps: requests are `.strict()`, so extra fields are rejected.
- **Server re-validation.** The function bundles the engine and the current data release and
  recalculates every save. Data-integrity problems (unknown Warframe/mod/slot, bad rank or polarity,
  outdated data release) are rejected. Gameplay problems (over capacity, variant clash) are saved
  as a draft with `validation.valid = false`.
- **No probing.** A missing build and someone else's build give the same answer: `not-found` from
  functions, `permission-denied` from Firestore reads.
- **Minimal user data.** `users/{uid}` holds only `createdAt`/`updatedAt`; no email or profile.
- **Limits.** 200 builds per account (`MAX_BUILDS_PER_USER`).
- **Versioning.** Each save stamps `gameDataVersion`, `schemaVersion` and `calculationVersion`.
  Opening an older build shows a notice; saving explicitly migrates it to the current release.
- **Routes.** `/builds` lists your builds; `/builder/[warframe]?build=[id]` edits one;
  `/builds/[id]` resolves the Warframe and redirects there.
- **Tests.** `functions/tests` unit-tests the pure `prepareBuild`; `tests/integration` runs the real
  functions against the Auth/Firestore/Functions emulators (signed-out, forged owner, unknown mod,
  outdated data, cross-user read/update/delete, drafts, update, delete).

## Security rules (V0.1)

| Path                     | Read                   | Write        |
| ------------------------ | ---------------------- | ------------ |
| `system/gameDataCurrent` | anyone                 | nobody       |
| `users/{uid}`            | that user              | backend only |
| `builds/{id}`            | owner (`ownerId`) only | backend only |
| anything else            | denied                 | denied       |
| Storage `game-data/**`   | anyone                 | backend only |
