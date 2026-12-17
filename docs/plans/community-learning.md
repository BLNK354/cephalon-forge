# Plan: learning from players' builds

Status: done (2026-12-17). The build maker uses the counts once a Warframe and goal
has enough liked builds.

## The idea

The build maker picks mods by a score that only looks at stats. It doesn't know which stats each
Warframe's abilities use, so Nuke builds come out much the same on every Warframe, and it can't
choose augments or judge arcanes.

Players do know. Once many players publish builds, the site can count what the well-liked builds
for each Warframe and goal use, and let the build maker lean on that. No AI model is trained: the
"learning" is counting, done once a day. Counting is free, shows exactly why something was picked,
and is easy to fix when it goes wrong.

## What already exists

- Published builds (`published/{id}`) store the Warframe, goal, content, mods, arcanes, shards,
  Forma count, game data version and `likeCount`.
- One like per account per build (`likes/{buildId_uid}`), counted by the security rules.
- Moderators can pick builds and hide reported ones.

So no new data has to be collected. The work is counting it, serving the counts, and using them.

## How it works

### 1. Count once a day

A Vercel daily job (free on Hobby) calls `GET /api/cron/community-stats`, protected by a
`CRON_SECRET`. It reads the public published builds with the Admin SDK and, for each Warframe and
goal, works out:

- **Which items liked builds use:** for every mod, augment, arcane and shard effect, the share of
  builds that use it, weighted by likes.
- **Which stats liked builds push:** the average Ability Strength, Duration, Efficiency and Range of
  those builds, calculated by the build engine. This is how the site learns that, say, Saryn Nuke
  builds favour Range and Strength while Mesa's favour Strength and Efficiency.
- **How sure it is:** the number of builds, authors and likes behind each number.

It writes one small summary per Warframe to `communityStats/{warframeId}` (server only, like
`aiUsage`).

### 2. Serve the summaries cheaply

`GET /api/player-stats/{warframeId}` returns the summary with a six-hour cache, so Vercel's cache
answers almost every request and Firestore is read a few times per Warframe per day, not once per
visit.

### 3. Use them

- **Build maker:** a new "Use what players use" option, on when there's enough data. It does two
  things:
  - The goal's targets for this Warframe come from what liked builds reach, so builds differ by
    Warframe.
  - Items players use often get bonus points when choosing. This is how augments get picked, since
    the score can't calculate them. Arcane and shard picks also come from players, replacing the
    site's own picks.
- **Labels:** anything chosen this way says so on the build card, like "Popular with players: in 72%
  of liked Nuke builds for Saryn Prime". The goal score itself stays the site's calculation, so
  numbers never become guesses.
- **Questions about a build:** the facts sheet gets a short "what players use" section, so the AI can
  answer "what do most people run on Saryn?" from real counts.
- **Warframe pages:** a "What players use" box with the top items per goal (optional extra).

## Keeping it honest

- **Enough data first:** a Warframe and goal only count once there are at least 20 builds with at
  least 3 likes each, from at least 10 different authors. Below that, the build maker works exactly
  as it does now, and the option says "Not enough player builds yet".
- **One author can't flood it:** each author's builds count as one vote per item, however many they
  publish.
- **Fake likes:** the rules already only let verified, unblocked accounts like a build, and never
  their own (`countsOwnLike` in `firestore.rules`, tested in `community.rules.test.ts`).
  Moderator-picked builds count double. Hidden and reported builds don't count.
- **Game updates:** builds made with older game data count for less each update, so the counts follow
  the game.
- **Privacy:** only builds players chose to publish publicly are counted, and only as totals. No names
  or ids go into the summaries. The publish screen says so under "Public", and that unlisted builds
  aren't counted. The site has no privacy page yet; when it gets one, it should say the same.

## Free-tier check

- **Firestore reads (50,000 a day free):** the daily count reads each public build once: about 10,000
  reads with 10,000 builds. Serving is cached, so it adds at most about 1,000 reads a day (two
  documents per Warframe every six hours), plus two per question asked. Past about 30,000 builds, the
  job will need to read only builds changed since the last run; it doesn't yet.
- **Firestore writes:** about 120 summary writes a day.
- **Vercel:** one daily job, and the work fits inside a 60-second function.
- **Cloudflare AI:** unchanged. The AI only reads the summaries through the facts sheet.

## Steps

1. **Rules and trust:** done already. Likes need a verified, unblocked account that isn't the
   author.
2. **Counting (done):** `countPlayerBuilds` in `packages/build-engine/src/community.ts`, the job in
   `apps/web/src/lib/communityStats/job.ts`, the route `/api/cron/community-stats`, and the
   schedule in `apps/web/vercel.json` (04:17 UTC daily). Originally: the stats function in the build engine (pure, unit-tested with made-up builds), then
   the daily job and `communityStats` documents.
3. **Serving (done):** `GET /api/player-stats/{warframeId}` (6-hour CDN cache), `usePlayerStats` in
   `apps/web/src/services/playerStats.ts`, and a "Player builds: …" line in "Make a whole build"
   showing how close the goal is to being learned from. Originally: the cached route, and a hook in the builder that loads the summary.
4. **Build maker (done):** `playerRule` and `PLAYER_BONUS` in `community.ts`, and the `players`
   option of `makeBuilds`. The goal's ability-stat targets follow what liked builds reach (same
   points in all), mods get up to 12 bonus points by how many liked builds use them (so augments
   get picked), and arcanes players use in 25%+ of builds and their shards go in first. These
   only steer the choice: the shown score is still `GOAL_RULES`. A "Use what players use"
   checkbox appears when the goal is ready, and cards label what came from players.
5. **Questions (done):** `playerFacts` in `apps/web/src/lib/buildQuestion/facts.ts` adds a
   "What players use" section (per goal: builds and players, top mods and arcanes by share,
   shards per build, average ability stats), marked as counts, not calculations. It's read
   after the question is allowed, so refused questions cost no database reads.
6. **Test with fake data (done):** `pnpm test:players` runs
   `apps/web/src/lib/communityStats/fakePlayers.test.ts` in the Firestore emulator. It writes
   about 300 made-up builds (Saryn players push Range with Contagion Cloud, Mesa players drop
   Range with Narrow Minded and Ballistic Bullseye, a thin Nidus group, a blocked player's flood
   and some private builds), runs the real daily job, and checks the build maker: Saryn and
   Mesa Nuke builds came out at 190% and 79% Range (both 228% without player counts), each with
   its augment, and thin or untrusted data changed nothing.
7. **Docs and privacy text (done):** the publish screen's "Public" and "Unlisted" hints, the README's
   setup section for `CRON_SECRET` and the `pnpm test:players` script.

## What it won't do

- **It won't work at first.** With few players, most Warframes won't reach 20 liked builds. It grows
  with the site.
- **It won't make the score itself smarter.** The score stays the calculated one. Players' choices
  only steer what gets picked and are always labelled.
- **It won't copy whole builds.** It learns which items and stats are popular, not full builds, so it
  never republishes someone's build as its own.
