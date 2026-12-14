import { expect, test, type Page } from "@playwright/test";
import { equipMod, newAccount, openBuilder, save, signUp, uniqueName } from "./helpers";

const score = (page: Page) => page.getByRole("region", { name: "Goal score" });

test("a build is scored for a goal, and shared with its author's goal", async ({ page }) => {
  await signUp(page, newAccount(uniqueName("Saryn")));
  await openBuilder(page, "saryn-prime");
  const strength = score(page)
    .getByRole("listitem")
    .filter({ hasText: /Ability Strength.* now,/ });
  await score(page).getByLabel("Goal").selectOption("Nuke");
  await expect(strength).toContainText("13 / 35");
  await expect(strength).toContainText("100% now, all points at 200%");

  await equipMod(page, "Mod 1", "Intensify");
  await expect(strength).toContainText("20 / 35");
  await expect(score(page)).toContainText("Not in this score: ability damage.");
  await score(page).getByLabel("Goal").selectOption("Tank");
  await expect(score(page).getByText("Health, Shields and Armor", { exact: true })).toBeVisible();

  const id = await save(page);
  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Goal").selectOption("Nuke");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog.getByText("Your build is shared.")).toBeVisible();
  await page.goto(`/community/${id}`);
  await expect(score(page).getByLabel("Goal")).toHaveValue("nuke");
  await expect(strength).toContainText("20 / 35");

  await page.goto(`/compare?a=${id}&b=${id}`);
  await expect(page.getByRole("row", { name: /^Nuke/ }).getByRole("cell").last()).toHaveText(
    "Same",
  );
});
