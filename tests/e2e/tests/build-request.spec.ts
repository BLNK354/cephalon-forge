import { expect, test, type Page } from "@playwright/test";
import { signUp, waitForEditor } from "./helpers";

// The server reads requests with a word-matching stand-in here (AI_FAKE), not the real AI.

const maker = (page: Page) => page.getByRole("region", { name: "Make a whole build" });
const score = (page: Page) => page.getByRole("region", { name: "Goal score" });

test("asks signed-out players to sign in", async ({ page }) => {
  await page.goto("/builder");
  await expect(page.getByText("to describe a build in your own words.")).toBeVisible();
});

test("reads a typed request, then makes builds from it after a check", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder");
  await page
    .getByLabel("Describe the build you want")
    .fill("Volt Prime speed build, 2 forma, with vitality, no blind rage");
  await page.getByRole("button", { name: "Read my request" }).click();

  const readBack = page.getByText("Read by AI · check it before using").locator("..");
  await expect(readBack).toContainText("Volt Prime");
  await expect(readBack).toContainText("Speed");
  await expect(readBack).toContainText("Must haveVitality");
  await expect(readBack).toContainText("Leave outBlind Rage");
  await expect(readBack).toContainText("9 typed requests left today.");

  await page.getByRole("button", { name: "Open Volt Prime in the builder" }).click();
  await expect(page).toHaveURL("/builder/volt-prime");
  await waitForEditor(page);
  await maker(page).getByRole("button", { name: "Make builds with these" }).click();

  await expect(maker(page)).toContainText("Made from your typed request.");
  await expect(score(page).getByLabel("Goal")).toHaveValue("speed");
  await expect(maker(page).getByLabel("Most Forma")).toHaveValue("2");
  const first = maker(page).getByRole("listitem").filter({ hasText: "Build 1" });
  await expect(first).toContainText("Vitality");
  await expect(first).not.toContainText("Blind Rage");
});

test("says when a message isn't a build request", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder");
  await page.getByLabel("Describe the build you want").fill("tell me a joke");
  await page.getByRole("button", { name: "Read my request" }).click();
  await expect(page.getByText(/doesn't look like a build request/)).toBeVisible();

  // One request every few seconds per player.
  await page.getByLabel("Describe the build you want").fill("saryn nuke");
  await page.getByRole("button", { name: "Read my request" }).click();
  await expect(page.getByText(/^Wait \d+ seconds before the next request\.$/)).toBeVisible();
});
