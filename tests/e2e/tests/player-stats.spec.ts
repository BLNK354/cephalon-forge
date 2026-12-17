import { expect, test, type Page } from "@playwright/test";
import { FIRESTORE, openBuilder, OWNER } from "./helpers";

// A Warframe no other test counts builds for, so tests running side by side don't clash.
const FRAME = "nidus-prime";

const line = (page: Page) => page.getByTestId("player-stats");
const goal = (page: Page) => page.getByRole("region", { name: "Goal score" }).getByLabel("Goal");

const maker = (page: Page) => page.getByRole("region", { name: "Make a whole build" });

const int = (n: number) => ({ integerValue: String(n) });
const num = (n: number) => ({ doubleValue: n });
const list = (items: Record<string, unknown>[]) => ({
  arrayValue: {
    values: items.map((fields) => ({
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(fields).map(([k, v]) => [
            k,
            typeof v === "number" ? num(v) : { stringValue: v },
          ]),
        ),
      },
    })),
  },
});
const goalStats = (builds: number, authors: number, ready: boolean) => ({
  mapValue: {
    fields: {
      builds: int(builds),
      authors: int(authors),
      ready: { booleanValue: ready },
      likes: int(builds * 5),
      // Made up: Nidus players use Larva Burst and Arcane Energize.
      mods: list([{ id: "larva-burst", share: 0.75 }]),
      arcanes: list([{ id: "arcane-energize", share: 0.6 }]),
      shards: list([]),
      abilityStats: {
        mapValue: {
          fields: {
            abilityStrength: num(2.2),
            abilityDuration: num(1.2),
            abilityEfficiency: num(1.3),
            abilityRange: num(2.1),
          },
        },
      },
    },
  },
});

test("shows how many liked player builds are counted for the goal", async ({ page }) => {
  // What the daily count writes, past the rules (browsers can't write it).
  const res = await page.request.patch(`${FIRESTORE}/communityStats/${FRAME}`, {
    headers: OWNER,
    data: {
      fields: {
        warframeId: { stringValue: FRAME },
        goals: {
          mapValue: { fields: { nuke: goalStats(24, 12, true), tank: goalStats(4, 3, false) } },
        },
      },
    },
  });
  expect(res.ok()).toBe(true);

  const reply = await page.request.get(`/api/player-stats/${FRAME}`);
  expect(reply.headers()["cache-control"]).toContain("s-maxage=");
  expect((await reply.json()).goals.nuke.builds).toBe(24);
  expect((await page.request.get("/api/player-stats/not-a-frame")).status()).toBe(404);

  await openBuilder(page, FRAME);
  await goal(page).selectOption("Nuke");
  await expect(line(page)).toHaveText(
    "Player builds: Learning from 24 liked Nuke builds from 12 players.",
  );

  // Ready counts steer the build maker, and the card says what came from players.
  await expect(maker(page).getByLabel("Use what players use")).toBeChecked();
  await maker(page).getByRole("button", { name: "Make builds" }).click();
  const first = maker(page).getByRole("listitem").filter({ hasText: "Build 1" });
  await expect(first).toContainText("Steered by liked player builds for Nidus Prime.");
  await expect(first).toContainText("Larva Burst (in 75% of liked Nuke builds)");
  await expect(first).toContainText("Arcane Energize · in 60% of liked Nuke builds");

  await goal(page).selectOption("Tank");
  await expect(maker(page).getByLabel("Use what players use")).toHaveCount(0);
  await expect(line(page)).toContainText("4 liked Tank builds from 3 players so far.");
  await goal(page).selectOption("Speed");
  await expect(line(page)).toContainText("No liked Speed builds from players yet.");
});
