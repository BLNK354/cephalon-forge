import { expect, test, type Locator, type Page } from "@playwright/test";
import { collection, equipMod, openBuilder, panel, slot } from "./helpers";

/** Drags with real mouse steps: the editor only picks an item up after a few pixels. */
async function drag(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  const start = (await from.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 + 12, start.y + start.height / 2, { steps: 3 });
  const end = (await to.boundingBox())!;
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 });
  await page.mouse.up();
}

const card = (page: Page, name: string) =>
  collection(page).getByRole("button", { name: new RegExp(`^${name}\\b`) });

test.describe("dragging", () => {
  test.beforeEach(async ({ page }) => {
    // Tall enough for the slots and the collection to be on screen together.
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openBuilder(page, "saryn-prime");
  });

  test("a mod goes from the collection to a slot, swaps, and comes back out", async ({ page }) => {
    await slot(page, "Mod 1").click();
    await page.getByLabel("Add a mod").fill("vitality");
    await drag(page, card(page, "Vitality"), slot(page, "Mod 2"));
    await expect(slot(page, "Mod 2")).toHaveAccessibleName(/: Vitality rank 10/);
    await expect(slot(page, "Mod 1")).toHaveAccessibleName(/: empty/);

    await equipMod(page, "Mod 5", "Intensify");
    await drag(page, slot(page, "Mod 2"), slot(page, "Mod 5"));
    await expect(slot(page, "Mod 5")).toHaveAccessibleName(/: Vitality rank 10/);
    await expect(slot(page, "Mod 2")).toHaveAccessibleName(/: Intensify rank 5/);

    await drag(page, slot(page, "Mod 2"), collection(page));
    await expect(slot(page, "Mod 2")).toHaveAccessibleName(/: empty/);
  });

  test("a mod can't be dropped where it doesn't fit", async ({ page }) => {
    await slot(page, "Mod 1").click();
    await page.getByLabel("Add a mod").fill("vitality");
    await drag(page, card(page, "Vitality"), slot(page, "Aura"));
    await drag(page, card(page, "Vitality"), slot(page, "Arcane 1"));
    await expect(slot(page, "Aura")).toHaveAccessibleName(/: empty/);
    await expect(slot(page, "Arcane 1")).toHaveAccessibleName(/: empty/);
  });

  test("a shard waits for an effect before it joins the build", async ({ page }) => {
    await collection(page).getByRole("button", { name: "Shards" }).click();
    await drag(page, card(page, "Place Crimson Archon Shard"), slot(page, "Shard 2"));
    await expect(slot(page, "Shard 2")).toHaveAccessibleName(/: empty/);
    await panel(page).getByRole("button", { name: "+10% Ability Strength" }).click();
    await expect(slot(page, "Shard 2")).toHaveAccessibleName(/Crimson.*\+10% Ability Strength/);

    await drag(page, slot(page, "Shard 2"), slot(page, "Shard 4"));
    await expect(slot(page, "Shard 4")).toHaveAccessibleName(/Crimson/);
    await expect(slot(page, "Shard 2")).toHaveAccessibleName(/: empty/);
  });

  test("Forma dropped on a slot asks for a polarity", async ({ page }) => {
    const forma = page.getByRole("region", { name: "Forma needed" });
    await drag(page, forma.getByRole("button", { name: /^Forma/ }), slot(page, "Mod 6"));
    await page.getByRole("dialog").getByRole("button", { name: "Zenurik" }).click();
    await expect(slot(page, "Mod 6")).toHaveAccessibleName(/Zenurik/);
    await expect(forma).toContainText(/Forma needed\s*1/);

    // Umbra Forma has one polarity, and doesn't go on the aura slot.
    await drag(page, forma.getByRole("button", { name: /^Umbra Forma/ }), slot(page, "Mod 7"));
    await expect(slot(page, "Mod 7")).toHaveAccessibleName(/Umbra/);
    await drag(page, forma.getByRole("button", { name: /^Umbra Forma/ }), slot(page, "Aura"));
    await expect(slot(page, "Aura")).not.toHaveAccessibleName(/Umbra/);
  });
});

test("Forma works with the keyboard alone", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  const forma = page.getByRole("region", { name: "Forma needed" });
  await forma.getByRole("button", { name: /^Forma/ }).press("Enter");
  await slot(page, "Mod 4").press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Madurai" }).press("Enter");
  await expect(slot(page, "Mod 4")).toHaveAccessibleName(/Madurai/);
  await expect(forma).toContainText(/Forma needed\s*1/);
});

test("the Warframe ring follows the search and opens the builder", async ({ page }) => {
  await page.goto("/builder");
  const ring = page.getByRole("region", { name: "Choose a Warframe" });
  await expect(async () => {
    await page.getByLabel("Search Warframes or abilities").fill("gauss");
    await expect(ring.getByRole("link")).toHaveAccessibleName("Select Gauss", { timeout: 500 });
  }).toPass();
  await ring.getByRole("button", { name: "Next Warframe" }).click();
  await ring.getByRole("link", { name: "Select Gauss Prime" }).click();
  await expect(page).toHaveURL("/builder/gauss-prime");
  // The art is really there, not a broken image.
  const portrait = page.locator('img[src="/game/warframes/gauss-prime.webp"]').last();
  await expect
    .poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});
