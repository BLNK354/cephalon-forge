# Cephalon Forge

A goal-driven Warframe build platform: a versioned game-data catalog, a deterministic build engine,
community builds and (later) AI-assisted generation.

> Cephalon Forge is an unofficial fan project and is not affiliated with or endorsed by Digital
> Extremes. Warframe and related content are trademarks of Digital Extremes Ltd.

**Status:** V0.1 feature-complete (Milestones A–E), verified locally against the Firebase
emulators, not yet deployed. Designed to run entirely on **free tiers with no credit card**
(Firebase Spark + Vercel Hobby). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Core rule

**AI understands the request. The Build Engine calculates. Validation verifies. The user decides.**

## Repository layout

```
apps/web/               Next.js 16 app (App Router, Tailwind 4)
packages/shared/        Zod schemas, types and constants shared by everything
packages/build-engine/  Deterministic build engine: pure TypeScript, no React/Firebase/AI
packages/game-data/     Published, immutable game-data releases + typed loader
data-pipeline/          Fetch → normalize → validate → publish game data
tests/security/         Firestore rules tests (run against the emulator)
firebase.json           Emulator, rules and index config
firestore.rules         Firestore security rules (the only server-side guard; see below)
```

## Requirements

| Tool    | Version | Why                                                  |
| ------- | ------- | ---------------------------------------------------- |
| Node.js | 24.12+  | Current Firebase SDK and rules-testing require it    |
| pnpm    | 10.x    | Workspace package manager (`npm install -g pnpm@10`) |
| Java    | 21+     | Firestore emulator                                   |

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
real Firebase project. Sign-in works locally too: create an email account on `/sign-in` (the code is
in the `pnpm dev` log), or use
"Continue with Google", which the Auth emulator answers with a fake account picker. Emulator
accounts and builds disappear when the emulators stop.

If you start the emulators from a terminal opened before Java 21 was installed, open a new one
first so `java` resolves to 21.

## Scripts

| Command             | What it does                                                              |
| ------------------- | ------------------------------------------------------------------------- |
| `pnpm dev`          | Start the Next.js dev server                                              |
| `pnpm emulators`    | Start the Auth and Firestore emulators                                    |
| `pnpm test`         | Unit tests (Vitest) in every package                                      |
| `pnpm test:rules`   | Firestore rules tests inside a temporary emulator                         |
| `pnpm test:players` | Made-up player builds counted and used by the build maker, in an emulator |
| `pnpm test:e2e`     | Browser tests against a production build and temporary emulators          |
| `pnpm lint`         | ESLint in every package                                                   |
| `pnpm typecheck`    | TypeScript in every package                                               |
| `pnpm format`       | Prettier write                                                            |
| `pnpm check`        | format check + lint + typecheck + unit tests                              |
| `pnpm build`        | Build every package that has a build step                                 |

`pnpm test:e2e` uses the Microsoft Edge installed on Windows (set `E2E_CHANNEL=chrome` for Chrome), so
there's no browser to download. Stop `pnpm emulators` first; both need the same ports. It always
uses the emulators, never the real Firebase project.

GitHub Actions runs the checks, rules tests and browser tests on every push to `main` and every pull
request (`.github/workflows/ci.yml`).

## Game data

Catalog data comes from [WFCD/warframe-items](https://github.com/WFCD/warframe-items) (MIT),
compiled from Digital Extremes' public data. See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

Updating to a new source version is three steps, with a human review in the middle:

```powershell
pnpm data:fetch --source-version v1.1276.60
```

```powershell
pnpm data:build --source-version v1.1276.60 --release v3
```

Read `packages/game-data/staging/v3/report.md` (errors, warnings, what changed, removed records).
If it looks right:

```powershell
pnpm data:publish --release v3
pnpm data:images   # refresh the art for the new release
```

Published releases are never overwritten. The build refuses to change the id of an existing record,
because saved builds reference those ids.

## Deploying for free (no credit card)

Everything runs on free tiers. Nothing here needs a payment method.

| Piece             | Free service                            | Notes                                                                                   |
| ----------------- | --------------------------------------- | --------------------------------------------------------------------------------------- |
| Sign-in           | Firebase Authentication, **Spark** plan | Google + email/password                                                                 |
| Saved builds      | Cloud Firestore, **Spark** plan         | Daily free quota; if it's exceeded, writes stop until the next day; you're never billed |
| Website (Next.js) | **Vercel Hobby**                        | Non-commercial use only (no ads)                                                        |

There are no Cloud Functions (they need the paid Blaze plan). Except for emailed codes (below), the
browser writes directly and `firestore.rules` enforces everything a backend would: owner-only access, private visibility,
exact document shape, size limits and server timestamps.

### 1. Firebase (Spark)

1. Create a project in the [Firebase console](https://console.firebase.google.com/). Stay on the
   free **Spark** plan; don't upgrade.
2. **Authentication → Sign-in method:** enable **Google** and **Email/Password**.
3. **Firestore Database → Create database** (production mode; our rules replace the defaults).
4. **Project settings → Your apps → Web app:** register an app and keep its config values.
5. Deploy the rules and the list indexes from this repo:

```powershell
npx firebase login
```

```powershell
npx firebase deploy --only firestore --project <your-project-id>
```

### 2. Vercel (Hobby)

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account and import
   `cephalon-forge`.
2. Set **Root Directory** to `apps/web` (Vercel detects Next.js and pnpm).
3. Add environment variables from the Firebase web app config:
   `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`,
   `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`. Don't set
   `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` there.
4. Deploy. Then in Firebase **Authentication → Settings → Authorized domains**, add your
   `*.vercel.app` domain so Google sign-in works there.

### 3. Emailed codes

New email accounts are verified with a 6-digit code, and forgotten passwords are replaced with one.
Small routes on Vercel (`/api/email-code/*`, `/api/password-reset/*`) make and check them, and need two
secrets: a Firebase key, to mark the address as verified or set the password, and a mailbox, to send
from. Without them neither works; Google sign-in still does.

1. **Mailbox.** Make a separate Gmail account for the site, because players may see its address. Then
   either:
   - **Brevo** (used by the live site; free, 300 emails a day): sign up with that address, verify it as a
     sender, and generate an SMTP key under Settings → SMTP & API. IP blocking for SMTP keys
     (Settings → Security → Authorized IPs) must be off, because Vercel's addresses change.
   - **Gmail itself** (about 500 a day): turn on 2-Step Verification and create an app password at
     [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords). Google doesn't
     offer them on every account.
2. **Firebase key.** Firebase console → Project settings → Service accounts → **Generate new private
   key**. It gives full access to the project: don't commit, share or paste it anywhere but Vercel,
   and delete the downloaded file afterwards.
3. **Vercel → Settings → Environment Variables**, for Production only, marked **Sensitive**:
   `FIREBASE_SERVICE_ACCOUNT` (everything in the file), `SMTP_USER` and `SMTP_PASS`. For Brevo
   those are its SMTP login and key, plus `SMTP_HOST` (`smtp-relay.brevo.com`) and `MAIL_FROM` (the
   sender address). For Gmail, the address and the app password.
4. Redeploy; new variables only apply to new deployments.

Locally no email is sent: the code is printed in the `pnpm dev` log.

The Firebase web config identifies the project; it isn't a secret. Never put real secrets in any
`NEXT_PUBLIC_*` variable.

### 4. Daily count of player builds

Once a day (04:17 UTC, set in `apps/web/vercel.json`) Vercel calls `/api/cron/community-stats`, which
counts what liked public builds use so the build maker can learn from them. It needs the Firebase key
from step 3 and one more secret:

1. Make up a long random string (for example a password manager's 40-character password).
2. **Vercel → Settings → Environment Variables**, Production, Sensitive: `CRON_SECRET` set to it.
3. Redeploy. Vercel sends it with each daily call; anyone else gets "Not allowed."

**Settings → Cron Jobs** in Vercel shows the job and can run it now. Without the secret the route
answers "The daily count isn't set up yet." and the build maker works as if no one had published.

## V0.1 milestones

- [x] **A. Working foundation:** monorepo, Next.js, Firebase emulators, shared schemas, tests
- [x] **B. Verified catalog:** game-data source review, importer, versioned manifest, catalog pages
- [x] **C. Functional editor:** slots, mods, ranks, polarity/Forma, capacity with tests
- [x] **D. Supported calculations:** stat effects, coverage reporting, reference tests
- [x] **E. Saved builds:** Google + email sign-in, private save/load/edit/delete

## V0.2 milestones

- [x] **1. Sharing:** public names, shared build pages, reports
- [x] **2. Browsing:** Community page, search, filters, copying a build, player pages
- [x] **3. Likes and moderation:** one like per player, popular and picked builds, moderator page
- [x] **4. Comments:** comments and replies on shared builds, with reports

## V0.3 milestones

- [x] **1. Comparing:** two builds side by side, saved or shared
- [x] **2. Goal scores:** how well a build fits a goal, with the points explained
- [x] **Max level:** the exact enemy level a build survives
- [x] **3. "Why this mod?":** what each mod, arcane and shard adds to the build
- [x] **4. Suggestions:** mods that raise a goal score with the capacity that's left

## V0.4 milestones

- [x] **1. Build maker:** whole builds for a goal within a Forma limit, without AI
- [x] **2. Typed requests:** "Saryn nuke for Steel Path, max 4 Forma" turned into build maker settings by AI
- [x] **3. Questions:** answers about a build, from its calculated numbers
- [x] **4. Learning from players:** a daily count of what liked public builds use, steering the build
      maker and answering "what do players run?" ([plan](docs/plans/community-learning.md))

## V0.5 milestones

Remixing shared builds ([plan](docs/plans/remix.md)):

- [x] **1. Remix engine:** keeps as much of a build as fits your Forma limit, missing mods and goal,
      and explains every change
- [x] **2. Opening a remix:** a Remix button on shared pages opens the build, unsaved, crediting its
      author
- [x] **3. Remix panel:** closest, best for the goal and fewer Forma, with typed requests, use and
      undo
- [x] **4. Comparing and credit:** "Remix of …" on shared pages, and a link to compare with the
      original

## V0.6 milestones

More equipment ([plan](docs/plans/loadouts.md)). All six phases are done: A (weapons), B
(companions), C (loadouts), D (Archwing and Necramechs), E (Kitguns and Zaws) and F (K-Drives,
Operator and Railjack).

- [x] **Weapon builder:** primary, secondary and melee weapons, with arsenal stats, damage
      numbers, heavy attacks and the combo multiplier
- [x] **Rivens:** typed in as the game shows them, counted in the stats
- [x] **Weapon build maker:** goal scores and whole builds for a goal, from settings or a typed
      request
- [x] **Sharing weapon builds:** publishing, the Community page's Equipment filter, copying,
      remixing, comparing, and learning from liked weapon builds
- [x] **Companions:** sentinels and beasts with health, shields, armour and precepts; sentinel
      weapons and beast claws in the weapon builder
- [x] **MOAs and Hounds:** built from parts, gilded or not, with their precepts and weapons
- [x] **Companion build maker:** survival and support goal scores, and whole builds for them
- [x] **Loadouts:** a Warframe, its weapons, a companion and its weapon from your saved builds,
      shared by link as a copy
- [x] **Loadouts working together:** the Warframe's aura on the weapons' numbers, notes with
      their reasons, making a whole loadout for one goal from settings or a typed request, and
      comparing two loadouts slot by slot
- [x] **Archwing:** Archwings with rank 30 stats, survival, abilities and speed goals and a build
      maker; arch-guns and arch-melee in the weapon builder, with arch-guns' heavy weapon numbers;
      the heavy weapon, Archwing, arch-gun and arch-melee in loadouts
- [x] **Necramechs:** Bonewidow and Voidrig with max rank stats, Necramech mods, survival and
      abilities goals and a build maker; a Necramech piece in loadouts, with its arch-gun as the
      heavy weapon
- [x] **Kitguns and Zaws:** built from parts (grip and loader, or grip and link), gilded or not,
      with their own arcane slot and Kitgun and Zaw arcanes; the weapon build maker covers them
- [x] **K-Drives:** the five boards with the wiki's speed, boost, jump and charge stats, K-Drive
      mods and a list of the cosmetic parts; a K-Drive piece in loadouts (no maker: tricks can't
      be scored fairly)
- [x] **Operator and Amps:** Amps built from a prism, scaffold and brace with damage and Amp
      energy numbers, the Focus school and Operator and Amp arcanes, and an Amp maker; an Operator
      and Amp piece in loadouts
- [x] **Railjack:** Plexus mods (integrated, aura, battle and tactical) with capacity and Forma,
      components whose rolled stats you type in, turrets and ordnance with damage numbers, and
      hull, shields and speed; a Railjack piece in loadouts (no maker: most Plexus mods only
      work under a condition and every component rolls its own stats)

How to become a moderator and handle reports: [docs/MODERATION.md](docs/MODERATION.md).

When `firestore.rules` or `firestore.indexes.json` changes, deploy them **before** the website. An
older site keeps working with newer rules, but not the other way round. New indexes take a few minutes
to build, and lists that need them fail until then. The emulators don't check indexes.

## Known limitations

- Catalog covers Warframes, abilities, Warframe mods, Warframe arcanes, Archon Shards, primary,
  secondary and melee weapons with their mods and arcanes, and sentinels, MOAs, Hounds and beasts
  with their mods and weapons, Archwings with arch-guns and arch-melee, Necramechs, Kitguns and
  Zaws with their parts, K-Drives, and Amps with Focus schools and Operator and Amp arcanes. No arch
  weapon or companion weapon Rivens, and no arch-gun arcanes, yet; companion, Archwing and
  Necramech builds can't be shared on their own yet, only inside a shared loadout. Necramech
  stats leave out Intrinsics' bonus. MOA, Hound, Kitgun and Zaw part stats are written by hand
  from the wiki, and so are Amp part stats. Zaws show no heavy attack, slam or slide numbers.
  Amp numbers leave out enemies, Operator arcanes and Focus nodes other than Madurai's Amp energy
  passives (those are shown as text). Amp builds can be shared only inside a shared loadout. Companion goal scores
  count what precepts do only as this site's own points (Vacuum, Regen…), not as calculated
  effects.
- Calculated stats: Ability Strength, Duration, Efficiency (and energy cost), Range, Sprint Speed,
  and the mod bonus for Health, Shields, Energy and Armor. Conditional effects, set bonuses,
  resistances, parkour and other mechanics are listed as "not calculated" in the builder.
- Health, Shields, Energy and Armor totals aren't shown: the data source only has rank 0 values,
  and the rank 30 bonus differs per Warframe. Catalog pages label base stats as source values.
- Ability Range stacking and the absence of ability-stat caps are assumptions, flagged as
  unconfirmed in the builder.
- Arcanes only add their extra revive to the stats, and Archon Shards only plain Ability Strength,
  Ability Duration, Health, Shields, Energy and Armor. Other arcane and shard effects are shown but
  listed as not calculated.
- No Helminth or ability buffs in calculations yet.
- The source doesn't say which slot each pre-installed polarity is on, so the builder places them
  on the first slots. Capacity and the Forma count don't depend on positions.
- Some capacity rules are unconfirmed or have conflicting sources (mismatch rounding, aura in a
  mismatched or Universal slot, Umbra cross-polarity). The builder flags them when they're used;
  see `packages/build-engine/src/rules/registry.ts`.
- Capacity assumes a rank 30 Warframe; the Mastery Rank capacity added in Update 38.5 isn't modelled.
- The Exilus slot is assumed unlocked (Exilus Adapter installed).
- Builds with problems can be saved as drafts, but not shared.
- Shared builds can only be opened by link; there's no page that lists them yet.
- Shared loadouts are by link only, never listed. Moderators can stop a player sharing them, but
  not block a single loadout.
- With no backend functions, the build engine's checks run in the browser before saving; the
  database rules check ownership, shape and sizes, but can't re-run the engine. A user tampering
  with their own private builds can only affect themselves. Shared builds are
  recalculated on their page.
- There's no per-account build limit or rate limit: Firestore rules can't count. On the free plan
  the worst case is hitting the daily quota (writes pause until the next day), never a bill.
- A build saved with an older data release opens with a notice and is updated to the current
  release when you save it again. The previous version isn't kept.
- No App Check yet (free on Spark); worth enabling before sharing the site widely.
- The Warframe art belongs to Digital Extremes and is used non-commercially. See
  [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md#images) for the rules and how to switch it off.
- The 3D look comes from layered 2D art; there are no 3D models.
- Catalog search/filter state isn't kept in the URL yet.
- Brand palette and visuals are provisional.
