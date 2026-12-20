import { expect, test } from "@playwright/test";
import {
  equipMod,
  newAccount,
  openBuilder,
  save,
  signUp,
  uniqueName,
  waitForEditor,
} from "./helpers";

test("a loadout is made from saved builds, shared as a copy, and shows a deleted build", async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  await signUp(page, newAccount(uniqueName("Loki")));

  await openBuilder(page, "saryn-prime");
  await page.getByLabel("Build name").fill("Spores");
  await equipMod(page, "Mod 3", "Intensify");
  await save(page);

  await page.goto("/builder/weapon/braton-prime");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Braton crit");
  await equipMod(page, "Mod 1", "Serration");
  await save(page);

  // Name a loadout, then choose a build for each piece.
  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Steel Path");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  const loadoutId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByRole("heading", { name: "Steel Path" })).toBeVisible();

  await page.getByLabel("Warframe", { exact: true }).selectOption("Spores (Saryn Prime)");
  await page.getByLabel("Primary", { exact: true }).selectOption("Braton crit (Braton Prime)");
  // A normal primary isn't a companion weapon.
  await expect(page.getByLabel("Companion weapon").getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Share by link" })).toBeDisabled();
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(page.getByRole("link", { name: "Open Braton crit in the builder" })).toHaveAttribute(
    "href",
    /\/builder\/weapon\/braton-prime\?build=/,
  );

  // Sharing copies each build.
  await page.getByRole("button", { name: "Share by link" }).click();
  await expect(page.getByRole("status")).toHaveText("Shared. Copy the link below.");
  await expect(page.getByRole("button", { name: "Update shared copy" })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/community/loadouts/${loadoutId}`);
  const article = visitor.getByRole("article");
  await expect(article.getByRole("heading", { name: "Steel Path", level: 1 })).toBeVisible();
  const warframe = article.getByRole("region", { name: "Spores" });
  await expect(warframe.getByText("Saryn Prime")).toBeVisible();
  await expect(warframe.getByText("Intensify")).toBeVisible();
  const primary = article.getByRole("region", { name: "Braton crit" });
  await expect(primary.getByText("Serration")).toBeVisible();

  // Deleting a build marks it missing in the loadout; the shared copy keeps it.
  await page.goto("/builds");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Braton crit" }).click();
  await expect(page.getByRole("button", { name: "Delete Braton crit" })).toHaveCount(0);
  await page.goto(`/loadouts/${loadoutId}`);
  await expect(page.getByText("Missing: this build was deleted.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Primary", { exact: true })).toHaveValue(/.+/);
  await visitor.reload();
  await expect(
    visitor.getByRole("region", { name: "Braton crit" }).getByText("Serration"),
  ).toBeVisible();

  // It can't be shared again until the missing build is replaced.
  await page.getByRole("button", { name: "Update shared copy" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "the Primary build was deleted" }),
  ).toBeVisible();
  await page.getByLabel("Primary", { exact: true }).selectOption("None");
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toContainText("Saved.");
  await expect(async () => {
    // There's a short wait between shares.
    await page.getByRole("button", { name: "Update shared copy" }).click();
    await expect(page.getByRole("status")).toHaveText("The shared copy now matches your builds.", {
      timeout: 2_000,
    });
  }).toPass({ timeout: 25_000 });
  await visitor.reload();
  await expect(visitor.getByRole("region", { name: "Spores" })).toBeVisible();
  await expect(visitor.getByRole("region", { name: "Braton crit" })).toHaveCount(0);

  // Stopping sharing ends the link.
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByRole("status")).toContainText("No longer shared");
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "This loadout isn't shared" })).toBeVisible();

  // The list shows it; deleting it leaves the builds.
  await page.goto("/loadouts");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Steel Path" }).click();
  await expect(page.getByText("No loadouts yet.", { exact: false })).toBeVisible();
  await page.goto("/builds");
  await expect(page.getByRole("button", { name: "Delete Spores" })).toBeVisible();
});
