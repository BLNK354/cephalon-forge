# Plan: remixing community builds (V0.5)

Status: done (2026-12-17). All five steps are live.

## The idea

A player finds a shared build they like but can't use as it is: they're missing a mod, they don't
want to spend 6 Forma, or they want it for a different goal. Today they can copy it and change it by
hand, or ask the build maker for a new build that has nothing to do with the original.

A remix sits between the two. It starts from the shared build, keeps as much of it as it can, and
changes only what the player's limits require or what clearly helps their goal. It then shows every
change and why, next to the original, credits the author, and saves nothing until the player
chooses to.

As with the rest of the site, the build engine does the work. The AI only reads a typed request
("no Umbral mods, max 2 Forma"), as it does in the build maker today. The explanations are worked
out by the engine, so every number in them is calculated.

## What already exists

- **Copying with credit:** "Copy to my builds" on a shared page saves a private copy with
  `basedOn`, and shared pages show "Based on …" while the original is public.
- **The build maker** (`makeBuilds`): goals, Forma limits, mods the player doesn't have, mods to
  include, shards and arcanes, and player counts.
- **Missing mods:** the "I don't have this mod" list, kept in the browser.
- **Typed requests:** `/api/build-request` turns words into goal, Forma limit, include and exclude.
- **Comparing:** `/compare?a=…&b=…` takes a shared build id or `my.` plus a saved build id, and
  `compareBuilds` in the engine.
- **Why this mod:** `explainItem` says what each item adds.

So V0.5 needs one new engine function and a remix screen that joins these.

## How it works

### 1. The engine: `remixBuild` (done)

In `packages/build-engine/src/remix.ts`, built on the build maker's search (`searchFor` and
`makeAt` in `generate.ts`, shared with `makeBuilds`):

- **Start from the original.** Its mods are the starting picks, not locked. Missing mods are taken
  out first.
- **Keeping a mod is worth points.** Each original mod still in the build adds a few points while
  choosing (not to the shown score), so a mod is only swapped when the swap clearly helps:
  8 points for "Closest to the original", 1 for "Best for the goal" (`KEEP_POINTS`).
- **Limits come first.** The Forma limit, missing mods and "must include" mods are always followed.
  If the original is over the Forma limit or over capacity, mods are taken out one at a time,
  each time the one whose loss costs least, and then the free slots are filled again.
- **Goal:** the original's goal by default, or one the player picks. Player counts are used as in
  the build maker when they're ready.
- **Arcanes, shards and the Reactor** stay as the original has them. Empty arcane and shard slots
  are filled only if the "Add shards" and "Add arcanes" settings say so.
- **What changed, and why** (`changes`), for every mod that differs: removed, with a reason
  (missing, over the Forma limit, over capacity, or something else helps the goal more) and what
  replaced it; added, with what it replaced and the goal points it adds (the score with it minus
  without it). Replacements are paired with the most alike mod: another version of the same mod
  first (Primed Flow and Flow), then the one with the most stats in common. `before` and `after`
  give score, Forma, capacity left, Max level and whether it's valid.
- Up to three remixes: "Closest to the original" and "Best for the goal" within the Forma limit,
  and "Fewer Forma" (closest, with half the limit) when it really uses fewer. The same mods are
  shown once. There's no separate "how strict" setting: the cards are the choice.

Unit tests (`tests/remix.test.ts`) with a Saryn build using three Umbral mods and 3 Forma: nothing
changes when it already fits; a missing mod is replaced and explained, with nothing else changed;
at 1 Forma it keeps at least 7 of its 10 mods; for another goal, "closest" changes less and "best
for the goal" scores more; every remix is valid, within the limit, and lists every change.

### 2. Opening a remix (done)

- A **Remix** button on shared pages (next to "Copy to my builds"), for everyone, signed in or not.
- It opens `/builder/{warframe}?remix={buildId}`. The builder loads the shared build (the browser
  can read public and unlisted published builds already) as an unsaved build, with `basedOn` set to
  it when it's public.
- A banner says "Remixing _{name}_ by _{author}_", with a link back.
- Nothing is saved: signing in and saving work as for any new build. Saving keeps the credit.

Built as `RemixLoader` in the builder and `remix` in the editor store (the original's name,
author, goal, configuration and, for public builds only, `basedOn`). Edits survive signing in.
A link for the wrong Warframe goes to the right one; a build no longer shared says so. After
saving, the banner says "Remix of …". Browser test: `tests/e2e/tests/remix.spec.ts`.

### 3. The remix panel (done)

In the builder, above "Make a whole build", only while remixing:

- Settings: goal (the score panel's, set to the original's when the remix opens), most Forma
  (defaults to the original's), and a "Mods you don't have" checkbox for each of the original's
  mods, which is the same missing-mods list the suggestions use. While remixing, the typed
  request box is here instead of in "Make a whole build" (added in step 5), so there's one box.
- Result cards: score, Forma, Max level and capacity as "original → remix", then the list of
  changes with reasons. "Use this remix" applies it to the editor; it can be undone, as in the build
  maker.
- If nothing needs to change, it says so ("This build already fits your limits").

Built as `RemixPanel` with `useRemixer` (always remixes the original, not the edited copy).
Changes read like "Flow → Primed Flow: you don't have it. Primed Flow adds 10 points." Browser
test: the second test in `remix.spec.ts`.

### 4. Comparing (done)

- Before saving, the result cards already show the main numbers side by side.
- After saving, a "Compare with the original" link opens `/compare?a={original}&b=my.{saved id}`,
  which shows everything side by side. The compare page doesn't need changes.

### 5. Credit and source (done, with step 4)

- Saved and published remixes keep `basedOn`, so their shared pages credit the original while it's
  public. The label becomes "Remix of …" when the build was made with the remix panel (a new
  optional `remix: true` beside `basedOn`; the rules need to allow it).
- Remixes of unlisted builds aren't credited by link, as with copies, so the private link doesn't
  spread.
- Optional extra: "Remixed N times" on shared pages. It needs a counter the rules check, so it's
  left out unless wanted.

Built: `remix: true` is saved only with `basedOn` and never changes (saved-build rules), and a
shared copy may carry it only if its saved build does (published rules); rule tests cover both.
Builds remixed before this change have no flag and keep "Based on". The shared page of a remix says
"Remix of … · Compare with the original"; the builder banner links to the comparison after saving.
The rules have to be deployed (`npx firebase deploy --only firestore`) before the site, or saving a
remix is refused.

## Keeping it honest

- The shown score is always the site's calculation; keeping-the-original points only steer.
- Every change has a reason the engine calculated. No AI-written explanations.
- A remix never saves or publishes itself.
- The original author's build is never changed; a remix is always a new build.

## Free-tier check

- All remix work runs in the browser, like the build maker. No new Firestore reads beyond loading
  the shared build once.
- The typed request uses the existing AI limits.
- One new optional field on saved and published builds. No new collections.

## Steps

1. **Engine (done):** `remixBuild` with change reasons, and unit tests.
2. **Opening a remix (done):** the Remix button, `?remix=` loading, the banner and credit.
3. **Remix panel (done):** settings, result cards with changes, use and undo.
4. **Comparing and credit (done):** the compare link after saving, `remix: true`, "Remix of …"
   labels, and the rules change with its tests.
5. **Browser tests and docs (done):** `remix.spec.ts` (three tests), README and
   `docs/ARCHITECTURE.md`. Typed requests were added to the remix panel here after all: while
   remixing, the request box moves from the build maker to the remix panel, so there's still only
   one. A mod a request leaves out is explained as "you asked to leave it out".

## What it won't do

- It won't use what you own in the game. It only knows the missing-mods list you keep on the site
  (full inventory is V0.8).
- It won't explain things the engine doesn't calculate, like ability damage. Those stay listed as
  "not calculated".
- It won't remix weapons or companions; those come with V0.6.
