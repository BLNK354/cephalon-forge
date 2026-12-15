import { expect, test, type Page } from "@playwright/test";
import { openBuilder, slot } from "./helpers";

const maker = (page: Page) => page.getByRole("region", { name: "Make a whole build" });
const score = (page: Page) => page.getByRole("region", { name: "Goal score" });

test("makes whole builds for a goal and can undo using one", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  await score(page).getByLabel("Goal").selectOption("Nuke");
  await maker(page).getByLabel("Most Forma").selectOption("4");
  await maker(page).getByRole("button", { name: "Make builds" }).click();

  const first = maker(page).getByRole("listitem").filter({ hasText: "Build 1" });
  await expect(first).toContainText(/\d+ \/ 100/);
  await expect(first).toContainText(/(No|\d) Forma · leaves \d+ capacity/);
  const made = Number.parseInt((await first.getByText(/^\d+ \/ 100$/).textContent())!);

  await maker(page).getByRole("button", { name: "Use build 1" }).click();
  await expect(maker(page)).toContainText("Your build now uses build 1.");
  const panelScore = score(page)
    .getByText(/^\d+ \/ 100$/)
    .first();
  await expect(panelScore).toHaveText(`${made} / 100`);
  await expect(slot(page, "Aura")).not.toHaveAccessibleName(/empty/);

  await maker(page).getByRole("button", { name: "Undo" }).click();
  await expect(slot(page, "Aura")).toHaveAccessibleName(/empty/);
});
