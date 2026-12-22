import { expect, test } from "@playwright/test";
import { collection, equipArcane, save, signUp, slot, waitForEditor } from "./helpers";

test("a Zaw is built from its parts, then its mods and arcanes", async ({ page }) => {
  await page.goto("/weapons");
  await page.getByRole("button", { name: "Kitgun & Zaw" }).click();
  await page.getByRole("link", { name: /^Balla \(Dagger\)/ }).click();
  await expect(page).toHaveURL("/weapons/balla-dagger");
  await expect(page.getByText("With the default parts: Laka grip and Jai link.")).toBeVisible();
  await page.getByRole("link", { name: "Build this weapon" }).click();
  await expect(page).toHaveURL("/builder/weapon/balla-dagger");
  await waitForEditor(page);

  // Balla with the Laka grip and Jai link: 220 damage. With the Korb grip: 248, as on the wiki's
  // Zaw Stats page. Two-handed grips don't fit a one-handed Zaw.
  const parts = page.getByRole("region", { name: "Parts" });
  const stats = page.getByRole("region", { name: "Arsenal stats", exact: true });
  await expect(parts.getByLabel("Grip")).toHaveValue("laka");
  await expect(parts.getByLabel("Link")).toHaveValue("jai");
  await expect(parts.getByLabel("Grip").locator("option", { hasText: "Jayap" })).toHaveCount(0);
  await expect(stats.getByText("Damage", { exact: true }).locator("..")).toContainText("220");
  await parts.getByLabel("Grip").selectOption("korb");
  await expect(stats.getByText("Damage", { exact: true }).locator("..")).toContainText("248");

  // A Zaw has its own arcane slot, for Zaw arcanes only; the usual slot doesn't list them.
  await equipArcane(page, "Zaw arcane", "Exodia Might");
  await slot(page, "Arcane").click();
  await collection(page).getByRole("searchbox").fill("Exodia");
  await expect(collection(page)).toContainText("0 arcanes");

  // Only a gilded Zaw takes a Zaw arcane.
  await parts.getByLabel("Gilded").uncheck();
  await expect(slot(page, "Zaw arcane")).toHaveAccessibleName(/has a problem/);
  await parts.getByLabel("Gilded").check();
  await expect(slot(page, "Zaw arcane")).not.toHaveAccessibleName(/has a problem/);
});

test("a Kitgun's parts are saved with the build", async ({ page }) => {
  await signUp(page);
  await page.goto("/builder/weapon/gaze-secondary");
  await waitForEditor(page);
  const parts = page.getByRole("region", { name: "Parts" });
  const stats = page.getByRole("region", { name: "Arsenal stats", exact: true });

  // Gaze with the Haymaker grip and Killstream loader: 39% critical chance, 31 rounds.
  await parts.getByLabel("Grip").selectOption("haymaker");
  await parts.getByLabel("Loader").selectOption("killstream");
  await expect(stats.getByText("Critical chance").locator("..")).toContainText("39%");
  await expect(stats.getByText("Magazine").locator("..")).toContainText("31");

  await page.getByLabel("Build name").fill("Gaze test");
  const id = await save(page);
  await page.goto("/builds");
  await page.getByRole("link", { name: /^Gaze test/ }).click();
  await expect(page).toHaveURL(`/builder/weapon/gaze-secondary?build=${id}`);
  await expect(parts.getByLabel("Grip")).toHaveValue("haymaker");
  await expect(parts.getByLabel("Loader")).toHaveValue("killstream");
  await expect(stats.getByText("Critical chance").locator("..")).toContainText("39%");
});
