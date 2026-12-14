import { expect, test } from "@playwright/test";
import { collection, openBuilder, slot } from "./helpers";

test("Exilus mods and augments have their own tabs", async ({ page }) => {
  await openBuilder(page, "gauss-prime");
  const tab = (name: string) => collection(page).getByRole("button", { name, exact: true });
  const card = (name: string) =>
    collection(page).getByRole("button", { name: new RegExp(`^${name}, `) });
  const cards = collection(page).getByRole("listitem");

  await slot(page, "Mod 1").click();
  await expect(tab("Mods")).toHaveAttribute("aria-pressed", "true");
  await expect(card("Vitality")).toBeVisible();
  await expect(card("Power Drift")).toHaveCount(0);
  await expect(card("Mach Crash")).toHaveCount(0);
  // Searching from Mods still finds everything that fits.
  await page.getByLabel("Add a mod").fill("mach crash");
  await expect(card("Mach Crash")).toBeVisible();

  // Augments are for the slot that was already selected.
  await tab("Augments").click();
  await expect(cards).toHaveCount(3);
  await card("Mach Crash").click();
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/: Mach Crash rank/);

  // Exilus opens the Exilus slot while it's free.
  await tab("Exilus").click();
  await expect(card("Vitality")).toHaveCount(0);
  await card("Power Drift").click();
  await expect(slot(page, "Exilus")).toHaveAccessibleName(/: Power Drift rank/);

  // Once it's taken, a normal slot can have Exilus mods too.
  await slot(page, "Mod 2").click();
  await tab("Exilus").click();
  await card("Cunning Drift").click();
  await expect(slot(page, "Mod 2")).toHaveAccessibleName(/: Cunning Drift rank/);
  await expect(slot(page, "Exilus")).toHaveAccessibleName(/: Power Drift rank/);

  await slot(page, "Exilus").click();
  await tab("Mods").click();
  await expect(tab("Mods")).toHaveAttribute("aria-pressed", "true");
  await expect(card("Vitality")).toBeVisible();
});
