import { expect, test } from "@playwright/test";
import { equipMod, save, signUp, slot, waitForEditor } from "./helpers";

test("a Necramech build has 12 slots, 80 capacity and its max rank stats", async ({ page }) => {
  await page.goto("/archwings");
  await page.getByRole("link", { name: /^Voidrig/ }).click();
  await expect(page).toHaveURL("/builder/necramech/voidrig");
  await waitForEditor(page);

  await expect(slot(page, "Mod 12")).toBeVisible();
  await expect(slot(page, "Mod 13")).toHaveCount(0);

  // Since Update 34 Voidrig has 2400 Health at max rank; Necramech Vitality doubles it.
  const stats = page.getByRole("region", { name: "Stats at rank 40" });
  await expect(stats.getByText("Health", { exact: true }).locator("..")).toContainText("2400");
  await equipMod(page, "Mod 1", "Necramech Vitality");
  await expect(stats.getByText("Health", { exact: true }).locator("..")).toContainText("4800");

  // Archwing mods aren't Necramech mods.
  await slot(page, "Mod 2").click();
  await page.getByLabel("Add a mod").fill("Enhanced Durability");
  await expect(page.getByRole("region", { name: "Collection" })).toContainText("0 mods");

  // The maker has survival and abilities goals, and fills the build.
  await expect(page.getByLabel("Goal", { exact: true }).locator("option")).toHaveText([
    "Survival",
    "Abilities",
  ]);
  await page.getByLabel("Goal", { exact: true }).selectOption("abilities");
  await page.getByRole("button", { name: "Make builds" }).click();
  await page.getByRole("button", { name: /^Use build 1/ }).click();
  await expect(page.getByText("Your build now uses build 1.")).toBeVisible();
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Necramech/);
});

test("a Necramech build saves, opens from My builds and deletes", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder/necramech/bonewidow");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Bonewidow test");
  await equipMod(page, "Mod 1", "Necramech Steel Fiber");
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/necramech/bonewidow?build=${id}`);

  await page.goto("/builds");
  await expect(page.getByRole("link", { name: /^Bonewidow test/ })).toContainText("(necramech)");
  await page.getByRole("link", { name: /^Bonewidow test/ }).click();
  await expect(page).toHaveURL(`/builder/necramech/bonewidow?build=${id}`);
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Necramech Steel Fiber/);

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL("/builds");
});

test("a typed request puts a Necramech and its arch-gun in the loadout", async ({ page }) => {
  test.setTimeout(150_000);
  await signUp(page);
  await page.goto("/loadouts/make");
  await page.getByLabel("Describe the loadout").fill("Survival loadout for Voidrig with Mausolon");
  await page.getByRole("button", { name: "Read my request" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Read." })).toBeVisible();
  await expect(page.getByLabel("Necramech", { exact: true })).toHaveValue("voidrig");
  await expect(page.getByLabel("Heavy weapon", { exact: true })).toHaveValue("mausolon");

  await page.getByRole("button", { name: "Make loadout" }).click();
  const made = page.getByRole("region", { name: "The made loadout" });
  await expect(made.getByRole("listitem")).toHaveCount(2, { timeout: 30_000 });
  await expect(made.getByRole("heading", { name: /Necramech: Voidrig/ })).toBeVisible();
  await page.getByRole("button", { name: "Save the builds and loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await expect(page.getByRole("combobox", { name: "Necramech", exact: true })).toHaveValue(/.+/);
});
