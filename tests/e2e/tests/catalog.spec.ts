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
