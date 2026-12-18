import { expect, test } from "@playwright/test";
import { equipArcane, equipMod, panel, save, signUp, slot, waitForEditor } from "./helpers";

test("a weapon build shows arsenal stats and refuses clashing mods", async ({ page }) => {
  await page.goto("/weapons/soma-prime");
  await page.getByRole("link", { name: "Build this weapon" }).click();
  await expect(page).toHaveURL("/builder/weapon/soma-prime");
  await waitForEditor(page);

  const stats = page.getByRole("region", { name: "Arsenal stats", exact: true });
  await expect(stats.getByText("Damage", { exact: true }).locator("..")).toContainText("12");
  await equipMod(page, "Mod 1", "Serration");
  await equipMod(page, "Mod 2", "Point Strike");
  // Soma Prime: 12 damage × 2.65, 30% critical chance × 2.5.
  await expect(stats.getByText("Damage", { exact: true }).locator("..")).toContainText("31.8");
  await expect(stats.getByText("Critical chance").locator("..")).toContainText("75%");
  await expect(page.getByRole("region", { name: "Damage", exact: true })).toContainText(
    "No enemies, armour or conditions",
  );

  // Critical Delay can't be equipped with Point Strike.
  await slot(page, "Mod 3").click();
  await page.getByLabel("Add a mod").fill("Critical Delay");
  await expect(
    page.getByRole("region", { name: "Collection" }).getByRole("button", {
      name: /^Critical Delay, .*can't go with Point Strike/,
    }),
  ).toBeDisabled();

  // Forma from the slot panel.
  await slot(page, "Mod 2").click();
  await panel(page).getByRole("button", { name: "Naramon" }).click();
  await expect(slot(page, "Mod 2")).toHaveAccessibleName(/Naramon/);
});

test("a weapon build saves, opens from My builds and deletes", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder/weapon/braton-prime");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Braton test");
  await page.getByLabel("Orokin Catalyst").check();
  await equipMod(page, "Mod 1", "Serration");
  await equipArcane(page, "Arcane", "Primary Merciless");
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/weapon/braton-prime?build=${id}`);

  await page.reload();
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Serration rank 10/);
  await expect(page.getByLabel("Orokin Catalyst")).toBeChecked();
  await expect(page.getByLabel("Build name")).toHaveValue("Braton test");

  // My builds lists Warframe and weapon builds, with a filter once there's more than one kind.
  await page.goto("/builder/saryn-prime");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Saryn test");
  await save(page);
  await page.goto("/builds");
  await page.getByRole("button", { name: "Primary", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Saryn test" })).toHaveCount(0);
  await page.getByRole("link", { name: /^Braton test/ }).click();
  await expect(page).toHaveURL(`/builder/weapon/braton-prime?build=${id}`);
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Serration/);

  // /builds/[id] opens a weapon build in the weapon builder.
  await page.goto(`/builds/${id}`);
  await expect(page).toHaveURL(`/builder/weapon/braton-prime?build=${id}`);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL("/builds");
  await expect(page.getByRole("listitem").filter({ hasText: "Braton test" })).toHaveCount(0);
});

test("a melee build shows heavy attacks at the chosen combo", async ({ page }) => {
  await page.goto("/weapons/nikana-prime");
  await page.getByRole("link", { name: "Build this weapon" }).click();
  await expect(page).toHaveURL("/builder/weapon/nikana-prime");
  await waitForEditor(page);

  await equipMod(page, "Stance", "Blind Justice");
  await expect(slot(page, "Stance")).toHaveAccessibleName(/Blind Justice/);
  // Pick Pressure Point by its effect, so the test fails if the wrong one is ever listed.
  await slot(page, "Mod 1").click();
  await page.getByLabel("Add a mod").fill("Pressure Point");
  await page
    .getByRole("region", { name: "Collection" })
    .getByRole("button", { name: /^Pressure Point, .*\+120% Melee Damage$/ })
    .click();
  await equipMod(page, "Mod 2", "Blood Rush");

  // Nikana Prime: 990 heavy attack damage × 2.2 from Pressure Point.
  const melee = page.getByRole("region", { name: "Melee", exact: true });
  const row = (label: string) => melee.getByText(label, { exact: true }).locator("..");
  await expect(row("Heavy attack")).toContainText("2178");

  // At 12× the heavy attack is 12 times stronger and Blood Rush adds 0.4 × 11 to crit.
  await melee.getByLabel("Combo multiplier").fill("12");
  await expect(row("Heavy attack")).toContainText("26136");
  const stats = page.getByRole("region", { name: "Arsenal stats", exact: true });
  await expect(stats.getByText("Critical chance").locator("..")).toContainText("151.2%");
});

test("a Riven is typed in, counted and saved with the build", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder/weapon/soma-prime");
  await waitForEditor(page);
  await slot(page, "Mod 1").click();
  await page.getByRole("button", { name: "Add a Riven" }).click();
  const dialog = page.getByRole("dialog", { name: "Soma Riven" });
  await dialog.getByLabel("Trait 1", { exact: true }).selectOption("criticalChance");
  await dialog.getByLabel("Trait 1 value").fill("180");
  await dialog.getByLabel("Trait 2", { exact: true }).selectOption("multishot");
  await dialog.getByLabel("Trait 2 value").fill("100");
  // A third trait out of range only warns.
  await dialog.getByRole("button", { name: "Add a trait" }).click();
  await dialog.getByLabel("Trait 3", { exact: true }).selectOption("damage");
  await dialog.getByLabel("Trait 3 value").fill("999");
  await expect(dialog).toContainText("outside what a rank 8 Riven rolls");
  await dialog.getByRole("button", { name: "Remove trait 3" }).click();
  await dialog.getByRole("button", { name: "Save Riven" }).click();
  await expect(dialog).toHaveCount(0);

  // Soma Prime: 30% critical chance × 2.8, multishot 1 × 2; the Riven costs 18 halved by Madurai.
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/^Mod 1: Soma Riven rank 8/);
  const stats = page.getByRole("region", { name: "Arsenal stats", exact: true });
  await expect(stats.getByText("Critical chance").locator("..")).toContainText("84%");
  await expect(panel(page)).toContainText("Costs 9 capacity");

  await save(page);
  await page.reload();
  await waitForEditor(page);
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/^Mod 1: Soma Riven rank 8/);
  await expect(stats.getByText("Critical chance").locator("..")).toContainText("84%");
});
