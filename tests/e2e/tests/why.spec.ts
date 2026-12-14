import { expect, test, type Page } from "@playwright/test";
import { equipArcane, equipMod, openBuilder, slot, socketShard } from "./helpers";

const why = (page: Page) => page.getByRole("region", { name: /^Why this (mod|arcane|shard)\?$/ });

test("the builder shows what each item adds to the build", async ({ page }) => {
  await openBuilder(page, "excalibur");
  await slot(page, "Mod 1").click();
  await expect(why(page)).toHaveCount(0);

  await equipMod(page, "Mod 1", "Vitality");
  await expect(why(page)).toContainText(/Health\+0% →to \+100%/);
  await expect(why(page)).toContainText(/Max level49 →to 63/);
  await expect(why(page)).toContainText("Tank");

  // Removing it is what the panel predicted.
  await page.getByRole("button", { name: "Remove mod" }).click();
  await expect(page.getByLabel(/^Max level 49\./)).toBeVisible();
  await expect(why(page)).toHaveCount(0);

  await equipMod(page, "Mod 1", "Adaptation");
  await expect(why(page)).toContainText("It doesn't change any number this site calculates.");
  await expect(why(page)).toContainText("Also does this, but it isn't calculated");

  await equipArcane(page, "Arcane 1", "Arcane Energize");
  await expect(why(page)).toHaveAccessibleName("Why this arcane?");

  await socketShard(page, "Shard 1", "Crimson", "+10% Ability Strength");
  await expect(why(page)).toHaveAccessibleName("Why this shard?");
  await expect(why(page)).toContainText(/Ability Strength100% →to 110%/);
});
