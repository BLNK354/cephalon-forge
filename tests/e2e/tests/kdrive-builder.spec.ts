import { expect, test } from "@playwright/test";
import {
  equipMod,
  newAccount,
  save,
  signUp,
  slot,
  uniqueName,
  waitForEditor,
  putInLoadout,
} from "./helpers";

test("a K-Drive build has 8 slots, the wiki's stats and no maker", async ({ page }) => {
  await page.goto("/archwings");
  await page.getByRole("link", { name: /^Bad Baby/ }).click();
  await expect(page).toHaveURL("/builder/k-drive/bad-baby");
  await waitForEditor(page);

  await expect(slot(page, "Mod 8")).toBeVisible();
  await expect(slot(page, "Mod 9")).toHaveCount(0);

  // Every K-Drive has 18 Speed and a 1.5 s jump charge; Extreme Velocity adds 30%.
  const stats = page.getByRole("region", { name: "Stats at rank 30" });
  const line = (label: string) => stats.getByText(label, { exact: true }).locator("..");
  await expect(line("Speed")).toContainText("18");
  await expect(line("Jump Charge Time")).toContainText("1.5 s");
  await equipMod(page, "Mod 1", "Extreme Velocity");
  await expect(line("Speed")).toContainText("23.4");
  await equipMod(page, "Mod 2", "Pop Top");
  await expect(line("Jump Charge Time")).toContainText("0.6 s");

  // Archwing mods aren't K-Drive mods, and there's no score or maker.
  await slot(page, "Mod 3").click();
  await page.getByLabel("Add a mod").fill("Enhanced Durability");
  await expect(page.getByRole("region", { name: "Collection" })).toContainText("0 mods");
  await expect(page.getByRole("button", { name: "Make builds" })).toHaveCount(0);

  // The other parts are listed; they don't change the stats.
  const parts = page.getByRole("region", { name: "Parts" });
  await expect(parts.getByText("Steeba")).toBeVisible();
  await expect(parts.getByText("Coldfusor")).toBeVisible();
});

test("a K-Drive build saves, opens from My builds and goes in a loadout", async ({ page }) => {
  test.setTimeout(120_000);
  await signUp(page, newAccount(uniqueName("Rider")));
  await page.goto("/builder/k-drive/flatbelly");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Flatbelly speed");
  await equipMod(page, "Mod 1", "Nitro Boost");
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/k-drive/flatbelly?build=${id}`);

  await page.goto("/builds");
  const link = page.getByRole("link", { name: /^Flatbelly speed/ });
  await expect(link).toContainText("(K-Drive)");
  await link.click();
  await expect(page).toHaveURL(`/builder/k-drive/flatbelly?build=${id}`);
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Nitro Boost/);

  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Open world");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await putInLoadout(page, "K-Drive", "Flatbelly", "Flatbelly speed");
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(
    page.getByRole("link", { name: "Edit Flatbelly speed in the builder" }),
  ).toHaveAttribute("href", new RegExp(`^/builder/k-drive/flatbelly\\?build=${id}&loadout=`));
});
