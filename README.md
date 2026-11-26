# Cephalon Forge

A goal-driven Warframe build platform: a versioned game-data catalog, a deterministic build engine,
and (later) community builds and AI-assisted generation.

> Cephalon Forge is an unofficial fan project and is not affiliated with or endorsed by Digital
> Extremes. Warframe and related content are trademarks of Digital Extremes Ltd.

**Status:** V0.1 in development. Milestone A (working foundation) is complete. See
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the milestone list below.

## Core rule

**AI understands the request. The Build Engine calculates. Validation verifies. The user decides.**

## Repository layout

```
apps/web/               Next.js 16 app (App Router, Tailwind 4)
packages/shared/        Zod schemas, types and constants shared by everything
packages/build-engine/  Deterministic build engine: pure TypeScript, no React/Firebase/AI
packages/game-data/     Published, immutable game-data releases + typed loader
data-pipeline/          Fetch → normalize → validate → publish game data
functions/              Firebase Cloud Functions (bundled with esbuild)
tests/security/         Firestore rules tests (run against the emulator)
firebase.json           Emulator, rules and functions config
firestore.rules         Firestore security rules
storage.rules           Storage security rules
```

## Requirements

| Tool    | Version | Why                                                          |
| ------- | ------- | ------------------------------------------------------------ |
| Node.js | 24.12+  | Current Firebase SDK, Admin SDK and rules-testing require it |
| pnpm    | 10.x    | Workspace package manager (`npm install -g pnpm@10`)         |
| Java    | 21+     | Firestore and Storage emulators                              |

The Firebase CLI is installed as a dev dependency, so `npx firebase …` works without a global install.

## Getting started

```powershell
pnpm install
copy .env.example apps\web\.env.local   # emulator mode needs only NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true
```

Run the emulators and the web app in two terminals:

```powershell
pnpm emulators
```

```powershell
pnpm dev
```

- Web app: http://localhost:3000 (the homepage shows "Emulators connected" when both are running)
- Emulator UI: http://127.0.0.1:4000

Local development uses the `demo-cephalon-forge` project id, which the emulators accept without a
real Firebase project. Sign-in works locally too: create an email account on `/sign-in`, or use
"Continue with Google", which the Auth emulator answers with a fake account picker. Emulator
accounts and builds disappear when the emulators stop.

If you start the emulators from a terminal opened before Java 21 was installed, open a new one
first so `java` resolves to 21.

## Scripts

| Command                 | What it does                                                                |
| ----------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`              | Start the Next.js dev server                                                |
| `pnpm emulators`        | Build functions, then start Auth/Firestore/Functions/Storage emulators      |
| `pnpm test`             | Unit tests (Vitest) in every package                                        |
| `pnpm test:rules`       | Firestore rules tests inside a temporary emulator                           |
| `pnpm test:integration` | Save/load/update/delete through real Functions + Auth + Firestore emulators |
| `pnpm lint`             | ESLint in every package                                                     |
| `pnpm typecheck`        | TypeScript in every package                                                 |
| `pnpm format`           | Prettier write                                                              |
| `pnpm check`            | format check + lint + typecheck + unit tests                                |
| `pnpm build`            | Build every package that has a build step                                   |

## Game data

Catalog data comes from [WFCD/warframe-items](https://github.com/WFCD/warframe-items) (MIT),
compiled from Digital Extremes' public data. See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

Updating to a new source version is three steps, with a human review in the middle:

```powershell
pnpm data:fetch --source-version v1.1276.52
```

```powershell
pnpm data:build --source-version v1.1276.52 --release v2
```

Read `packages/game-data/staging/v2/report.md` (errors, warnings, what changed, removed records).
If it looks right:

```powershell
pnpm data:publish --release v2
```

Published releases are never overwritten. The build refuses to change the id of an existing record,
because saved builds reference those ids.

## Connecting a real Firebase project (not needed for local dev)

1. Create a project in the Firebase console.
2. Enable **Authentication → Sign-in method → Google** and **Email/Password**.
3. Create a **Firestore** database and enable **Storage**.
4. Register a **Web app** and copy its config into `apps/web/.env.local` (see `.env.example`).
   Set `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=false` to talk to the real project.
5. Run `npx firebase login`, then `npx firebase use --add` and pick the project.
   Keep `demo-cephalon-forge` as the default for local work.
6. Deploy rules, the `builds` index and functions:
   `npx firebase deploy --only firestore,storage,functions --project <your-project>`.
   Functions need the Blaze (pay-as-you-go) plan; consider adding App Check before going public.

Never put server secrets (AI keys, service accounts) in `.env.local` or any `NEXT_PUBLIC_*` variable.

## V0.1 milestones

- [x] **A. Working foundation:** monorepo, Next.js, Firebase emulators, shared schemas, tests
- [x] **B. Verified catalog:** game-data source review, importer, versioned manifest, catalog pages
- [x] **C. Functional editor:** slots, mods, ranks, polarity/Forma, capacity with tests
- [x] **D. Supported calculations:** stat effects, coverage reporting, reference tests
- [x] **E. Saved builds:** Google + email sign-in, private save/load/edit/delete

## Known limitations

- Catalog covers Warframes, abilities and Warframe mods only. No arcanes or Archon Shards yet.
- Calculated stats: Ability Strength, Duration, Efficiency (and energy cost), Range, Sprint Speed,
  and the mod bonus for Health, Shields, Energy and Armor. Conditional effects, set bonuses,
  resistances, parkour and other mechanics are listed as "not calculated" in the builder.
- Health, Shields, Energy and Armor totals aren't shown: the data source only has rank 0 values,
  and the rank 30 bonus differs per Warframe. Catalog pages label base stats as source values.
- Ability Range stacking and the absence of ability-stat caps are assumptions, flagged as
  unconfirmed in the builder.
- No arcanes, Archon Shards, Helminth or ability buffs in calculations yet.
- The source doesn't say which slot each pre-installed polarity is on, so the builder places them
  on the first slots. Capacity and the Forma count don't depend on positions.
- Some capacity rules are unconfirmed or have conflicting sources (mismatch rounding, aura in a
  mismatched or Universal slot, Umbra cross-polarity). The builder flags them when they're used;
  see `packages/build-engine/src/rules/registry.ts`.
- Capacity assumes a rank 30 Warframe; the Mastery Rank capacity added in Update 38.5 isn't modelled.
- The Exilus slot is assumed unlocked (Exilus Adapter installed).
- Saved builds are private only (no sharing until V0.2), up to 200 per account. Builds with problems
  can be saved as drafts and are labelled as such.
- A build saved with an older data release opens with a notice and is updated to the current
  release when you save it again. The previous version isn't kept.
- No App Check or per-minute rate limiting yet; add both before a public launch.
- No images: Warframe artwork belongs to Digital Extremes and isn't licensed for this project.
- Catalog search/filter state isn't kept in the URL yet.
- Nothing has been deployed yet; it's all verified against the local emulators. Deploying needs
  your Firebase project (see above).
- Brand palette and visuals are provisional.
