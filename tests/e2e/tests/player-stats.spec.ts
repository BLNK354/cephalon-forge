import { expect, test, type Page } from "@playwright/test";
import { FIRESTORE, openBuilder, OWNER } from "./helpers";

// A Warframe no other test counts builds for, so tests running side by side don't clash.
const FRAME = "nidus-prime";

const line = (page: Page) => page.getByTestId("player-stats");
const goal = (page: Page) => page.getByRole("region", { name: "Goal score" }).getByLabel("Goal");

const int = (n: number) => ({ integerValue: String(n) });
const goalStats = (builds: number, authors: number, ready: boolean) => ({
  mapValue: {
    fields: { builds: int(builds), authors: int(authors), ready: { booleanValue: ready } },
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
  await goal(page).selectOption("Tank");
  await expect(line(page)).toContainText("4 liked Tank builds from 3 players so far.");
  await goal(page).selectOption("Speed");
  await expect(line(page)).toContainText("No liked Speed builds from players yet.");
});
