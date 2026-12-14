import { expect, test } from "@playwright/test";
import { equipMod, openBuilder } from "./helpers";

test("the exact level a build survives is beside the Warframe's name", async ({ page }) => {
  await openBuilder(page, "excalibur");
  const counter = page.getByLabel(/^Max level \d+\. What this means$/);
  await expect(counter).toHaveText("Max level49");
  await equipMod(page, "Mod 1", "Vitality");
  await expect(counter).toHaveText("Max level63");

  await counter.click();
  await expect(page.getByText(/^At level 63, this build survives 30 hits/)).toBeVisible();
  await counter.click();
  await expect(page.getByText(/^At level 63, this build survives 30 hits/)).toBeHidden();
});
