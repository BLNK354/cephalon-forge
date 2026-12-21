import { expect, test } from "@playwright/test";
import { equipMod, save, signUp, slot, waitForEditor } from "./helpers";

test("an Archwing build shows rank 30 stats, and its weapons are built as weapons", async ({
  page,
}) => {
  await page.goto("/archwings");
  await page.getByRole("link", { name: /^Amesha/ }).click();
  await expect(page).toHaveURL("/builder/archwing/amesha");
  await waitForEditor(page);

  // Since Update 34 Amesha has 900 Health at rank 30; Enhanced Durability doubles it.
  const stats = page.getByRole("region", { name: "Stats at rank 30" });
  await expect(stats.getByText("Health", { exact: true }).locator("..")).toContainText("900");
  await equipMod(page, "Mod 1", "Enhanced Durability");
  await expect(stats.getByText("Health", { exact: true }).locator("..")).toContainText("1800");

  // Warframe mods aren't Archwing mods.
  await slot(page, "Mod 2").click();
  await page.getByLabel("Add a mod").fill("Vitality");
  await expect(page.getByRole("region", { name: "Collection" })).toContainText("0 mods");

  // An arch-gun has other stats as a heavy weapon, and takes no Riven yet.
  await page.goto("/weapons/imperator");
  await expect(page.getByRole("heading", { name: "As a heavy weapon, unmodded" })).toBeVisible();
  await page.goto("/builder/weapon/imperator");
  await waitForEditor(page);
  const arsenal = page.getByRole("region", { name: "Arsenal stats", exact: true });
  await expect(arsenal.getByText("Damage", { exact: true }).locator("..")).toContainText("50");
  await page.getByLabel("Numbers for").selectOption("heavy");
  await expect(arsenal.getByText("Damage", { exact: true }).locator("..")).toContainText("100");
  await slot(page, "Mod 1").click();
  await expect(page.getByRole("button", { name: "Add a Riven" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Exilus: / })).toHaveCount(0);
});

test("an Archwing build saves, opens from My builds and deletes", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder/archwing/odonata-prime");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Odonata test");
  await equipMod(page, "Mod 1", "Hyperion Thrusters");
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/archwing/odonata-prime?build=${id}`);

  await page.goto("/builds");
  await expect(page.getByRole("link", { name: /^Odonata test/ })).toContainText("(archwing)");
  await page.getByRole("link", { name: /^Odonata test/ }).click();
  await expect(page).toHaveURL(`/builder/archwing/odonata-prime?build=${id}`);
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Hyperion Thrusters/);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL("/builds");
});

test("a typed request puts an Archwing and its weapons in the loadout", async ({ page }) => {
  test.setTimeout(150_000);
  await signUp(page);
  await page.goto("/loadouts/make");
  await page
    .getByLabel("Describe the loadout")
    .fill("Speed loadout for Saryn Prime with Odonata Prime, Imperator and Kaszas");
  await page.getByRole("button", { name: "Read my request" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Read." })).toBeVisible();
  await expect(page.getByLabel("Archwing", { exact: true })).toHaveValue("odonata-prime");
  await expect(page.getByLabel("Arch-gun", { exact: true })).toHaveValue("imperator");
  await expect(page.getByLabel("Arch-melee", { exact: true })).toHaveValue("kaszas");
  await expect(page.getByLabel("Heavy weapon", { exact: true })).toHaveValue("");

  await page.getByRole("button", { name: "Make loadout" }).click();
  const made = page.getByRole("region", { name: "The made loadout" });
  await expect(made.getByRole("listitem")).toHaveCount(4, { timeout: 30_000 });
  await expect(made.getByRole("heading", { name: /Archwing: Odonata Prime/ })).toBeVisible();
  await page.getByRole("button", { name: "Save the builds and loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await expect(page.getByRole("combobox", { name: "Archwing", exact: true })).toHaveValue(/.+/);
});
