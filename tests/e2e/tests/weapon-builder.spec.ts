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

test("melee weapons wait for the melee builder", async ({ page }) => {
  await page.goto("/weapons/nikana-prime");
  await expect(page.getByRole("link", { name: "Build this weapon" })).toHaveCount(0);
  await page.goto("/builder/weapon/nikana-prime");
  await expect(page.getByRole("heading", { name: "Can't build this weapon yet" })).toBeVisible();
});
