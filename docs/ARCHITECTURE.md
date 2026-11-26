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

## Engine coverage

Effect coverage is reported on two axes instead of one: `implementation`
(implemented / partial / not_implemented) and `verification` (verified / unverified). That way
"we have code for it" and "we checked it against the game" are never mixed up.

## Security rules (V0.1)

| Path                     | Read                   | Write        |
| ------------------------ | ---------------------- | ------------ |
| `system/gameDataCurrent` | anyone                 | nobody       |
| `users/{uid}`            | that user              | backend only |
| `builds/{id}`            | owner (`ownerId`) only | backend only |
| anything else            | denied                 | denied       |
| Storage `game-data/**`   | anyone                 | backend only |
