import { expect, test } from "@playwright/test";

test("searching the catalog leads to a Warframe and its builder", async ({ page }) => {
  await page.goto("/warframes");
  const results = page.getByText(/^\d+ of \d+ Warframes$/);
  await expect(results).toBeVisible();

  const search = page.getByLabel("Search Warframes or abilities");
  // Typing before React has hydrated is lost, so retry until the list reacts.
  await expect(async () => {
    await search.fill("");
    await search.fill("miasma");
    await expect(results).toHaveText(/^2 of /, { timeout: 500 });
  }).toPass();

  await page.getByRole("button", { name: "Prime", exact: true }).click();
  await expect(results).toHaveText(/^1 of /);
  await page.getByRole("link", { name: /Saryn Prime/ }).click();
  await expect(page).toHaveURL("/warframes/saryn-prime");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Saryn Prime/);

  await page.locator('main a[href="/builder/saryn-prime"]').first().click();
  await expect(page).toHaveURL("/builder/saryn-prime");
});

test("an unknown Warframe shows a helpful page", async ({ page }) => {
  await page.goto("/builder/not-a-warframe");
  await expect(page.getByRole("heading", { name: "Warframe not found" })).toBeVisible();
});

test("filtering weapons by slot and class leads to a weapon's page", async ({ page }) => {
  await page.goto("/weapons");
  const results = page.getByText(/^\d+ of \d+ weapons$/);
  await expect(results).toBeVisible();

  // Clicking before React has hydrated is lost, so retry until the list reacts.
  await expect(async () => {
    await page.getByRole("button", { name: "Melee", exact: true }).click();
    await expect(page.getByRole("button", { name: "Melee", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 500 },
    );
  }).toPass();
  await page.getByLabel("Class").selectOption("Nikana");
  // Six Nikanas and the Sepfahn Zaw (one-handed Sepfahn is a Nikana).
  await expect(results).toHaveText(/^7 of /);

  await page.getByRole("link", { name: /Nikana Prime/ }).click();
  await expect(page).toHaveURL("/weapons/nikana-prime");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Nikana Prime/);
  await expect(page.getByRole("heading", { name: "Stances for Nikana" })).toBeVisible();
  await expect(page.getByText("Blind Justice")).toBeVisible();
});

test("an unknown weapon shows a not-found page", async ({ page }) => {
  await page.goto("/weapons/not-a-weapon");
  await expect(page.getByRole("heading", { name: "Weapon not found" })).toBeVisible();
});
