import { expect, test, type Page } from "@playwright/test";
import { openBuilder, slot } from "./helpers";

const suggestions = (page: Page) => page.getByRole("region", { name: "Suggested mods" });
const score = (page: Page) => page.getByRole("region", { name: "Goal score" });

test("suggested mods fit the goal and can be equipped or left out", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  await score(page).getByLabel("Goal").selectOption("Tank");
  const first = suggestions(page).getByRole("listitem").filter({ hasText: "Primed Redirection" });
  await expect(first).toContainText("+45 points");
  await expect(first).toContainText("Goes in Mod");

  const equipButtons = suggestions(page).getByRole("button", { name: /^Equip / });
  await expect(equipButtons).toHaveCount(3);
  await suggestions(page).getByRole("button", { name: "Show 5 more" }).click();
  await expect(equipButtons).toHaveCount(8);
  await suggestions(page).getByRole("button", { name: "Show fewer" }).click();

  // Mods the player doesn't have stay out, also after a reload.
  await page.getByRole("button", { name: "I don't have Primed Redirection" }).click();
  await expect(first).toHaveCount(0);
  await expect(suggestions(page)).toContainText("1 mod you don't have is left out.");
  await page.reload();
  await score(page).getByLabel("Goal").selectOption("Tank");
  await expect(suggestions(page)).toContainText("1 mod you don't have is left out.");
  await expect(first).toHaveCount(0);
  await suggestions(page).getByRole("button", { name: "Suggest them again" }).click();

  const scoreText = score(page).getByText(/^\d+ \/ 100$/);
  const before = Number.parseInt((await scoreText.textContent())!);
  await page.getByRole("button", { name: "Equip Primed Redirection" }).click();
  await expect(scoreText).toHaveText(`${before + 45} / 100`);
  await expect(
    page.getByRole("button", { name: /^Mod \d: Primed Redirection rank 10/ }),
  ).toHaveCount(1);
  await expect(slot(page, "Aura")).toHaveAccessibleName(/empty/);
  await expect(suggestions(page)).toContainText("Your aura slot is empty.");
});
