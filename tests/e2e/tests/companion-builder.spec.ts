import { expect, test } from "@playwright/test";
import { equipMod, panel, save, signUp, slot, waitForEditor } from "./helpers";

test("a sentinel build shows rank 30 stats and precepts in priority order", async ({ page }) => {
  await page.goto("/companions");
  await page.getByRole("link", { name: /^Helios Prime/ }).click();
  await expect(page).toHaveURL("/builder/companion/helios-prime");
  await waitForEditor(page);

  // Sentinel page "Max Stats": Helios Prime has 2450 Health at rank 30.
  const stats = page.getByRole("region", { name: "Stats at rank 30" });
  await expect(stats.getByText("Health").locator("..")).toContainText("2450");
  await equipMod(page, "Mod 4", "Enhanced Vitality");
  await expect(stats.getByText("Health").locator("..")).toContainText("8575");

  await equipMod(page, "Mod 1", "Investigator");
  await equipMod(page, "Mod 2", "Vacuum");
  const precepts = page.getByRole("region", { name: "Precepts" });
  await expect(precepts.getByRole("listitem")).toHaveText([/Investigator/, /Vacuum/]);

  // Kavat precepts don't fit a sentinel, and Link mods aren't for sentinels.
  await slot(page, "Mod 3").click();
  await page.getByLabel("Add a mod").fill("Charm");
  await expect(page.getByRole("region", { name: "Collection" })).toContainText("0 mods");
  await page.getByLabel("Add a mod").fill("Link Vitality");
  await expect(page.getByRole("region", { name: "Collection" })).toContainText("0 mods");

  // Forma from the slot panel.
  await panel(page).getByRole("button", { name: "Naramon" }).click();
  await expect(slot(page, "Mod 3")).toHaveAccessibleName(/Naramon/);

  // Its weapons are built on the weapon page, without Exilus or arcane slots.
  await page.getByRole("link", { name: "Build Sweeper Prime" }).click();
  await expect(page).toHaveURL("/builder/weapon/sweeper-prime");
  await waitForEditor(page);
  await expect(page.getByRole("button", { name: /^Exilus: / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Arcane: / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Arcanes" })).toHaveCount(0);
});

test("beast claws have a posture slot and a built-in Catalyst", async ({ page }) => {
  await page.goto("/builder/companion/smeeta-kavat");
  await waitForEditor(page);
  // Opened directly: after a link click, Next keeps the companion page's controls hidden in the page.
  await expect(page.getByRole("link", { name: "Build Smeeta Claws" })).toHaveAttribute(
    "href",
    "/builder/weapon/smeeta-claws",
  );
  await page.goto("/builder/weapon/smeeta-claws");
  await waitForEditor(page);
  await expect(page.getByText("Orokin Catalyst · built in")).toBeVisible();
  await expect(page.getByRole("button", { name: "Postures" })).toBeVisible();
  await equipMod(page, "Stance", "Assassin Posture");
  await equipMod(page, "Mod 1", "Maul");
  await expect(page.getByRole("region", { name: "Capacity" })).toContainText("Base60");
});

test("a companion build saves, opens from My builds and deletes", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder/companion/smeeta-kavat");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Smeeta test");
  await page.getByLabel("Orokin Reactor").check();
  await equipMod(page, "Mod 1", "Charm");
  await equipMod(page, "Mod 2", "Link Vitality");
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/companion/smeeta-kavat?build=${id}`);

  await page.reload();
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Charm rank 3/);
  await expect(page.getByLabel("Orokin Reactor")).toBeChecked();

  await page.goto("/builds");
  await expect(page.getByRole("link", { name: /^Smeeta test/ })).toContainText("(companion)");
  await page.getByRole("link", { name: /^Smeeta test/ }).click();
  await expect(page).toHaveURL(`/builder/companion/smeeta-kavat?build=${id}`);
  await expect(slot(page, "Mod 2")).toHaveAccessibleName(/Link Vitality/);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL("/builds");
  await expect(page.getByRole("listitem").filter({ hasText: "Smeeta test" })).toHaveCount(0);
});
