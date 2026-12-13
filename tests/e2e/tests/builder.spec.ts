import { expect, test } from "@playwright/test";
import {
  collection,
  equipArcane,
  equipMod,
  openBuilder,
  panel,
  slot,
  socketShard,
} from "./helpers";

test.beforeEach(({ page }) => openBuilder(page, "saryn-prime"));

test("mods, reactor and aura change capacity and stats", async ({ page }) => {
  const capacity = page.getByRole("region", { name: "Capacity" });
  const stats = page.getByRole("region", { name: "Stats" });
  // New builds start with a Reactor installed.
  await expect(capacity).toContainText("60 / 60 left");
  await page.getByLabel("Orokin Reactor").uncheck();
  await expect(capacity).toContainText("30 / 30 left");
  await page.getByLabel("Orokin Reactor").check();

  // Aerodynamic matches Saryn Prime's Vazarin aura slot: 7 doubled to 14.
  await equipMod(page, "Aura", "Aerodynamic");
  await expect(capacity).toContainText("74 / 74 left");

  // Intensify costs 11, halved and rounded up to 6 in the Madurai slot.
  await equipMod(page, "Mod 3", "Intensify");
  await expect(capacity).toContainText("68 / 74 left");
  await expect(stats).toContainText(/Ability Strength\s*130%/);

  await page.getByRole("slider", { name: /Rank/ }).fill("0");
  await expect(stats).toContainText(/Ability Strength\s*105%/);

  await page.getByRole("button", { name: "Remove mod" }).click();
  await expect(slot(page, "Mod 3")).toHaveAccessibleName(/: empty/);
  await expect(stats).toContainText(/Ability Strength\s*100%/);
});

test("changing a slot's polarity counts a Forma", async ({ page }) => {
  await slot(page, "Mod 4").click();
  await page.getByLabel("Slot polarity (Forma)").selectOption({ label: "Madurai" });
  await expect(page.getByRole("region", { name: "Forma needed" })).toContainText(
    /Forma needed\s*1/,
  );
});

test("going over capacity is reported as a problem", async ({ page }) => {
  await page.getByLabel("Orokin Reactor").uncheck();
  await equipMod(page, "Mod 5", "Umbral Intensify");
  await equipMod(page, "Mod 6", "Umbral Vitality");
  await expect(page.getByRole("region", { name: "Validation" })).toContainText(/1 problem to fix/);
});

test("arcanes and shards change stats, and what isn't calculated is listed", async ({ page }) => {
  const stats = page.getByRole("region", { name: "Stats" });

  await equipArcane(page, "Arcane 1", "Molt Augmented");
  await slot(page, "Arcane 2").click();
  await expect(collection(page).getByRole("button", { name: /^Molt Augmented\b/ })).toBeDisabled();

  await socketShard(page, "Shard 1", "Crimson", "+10% Ability Strength");
  await expect(stats).toContainText(/Ability Strength\s*110%/);
  await panel(page)
    .getByLabel(/Tauforged/)
    .check();
  await expect(stats).toContainText(/Ability Strength\s*115%/);

  await socketShard(page, "Shard 2", "Azure", "+150 Health");
  await expect(stats).toContainText(/Health\s*\+150/);
  await expect(page.getByRole("region", { name: "Validation" })).toContainText(
    "1 effect isn't calculated",
  );
});

test("a shard for a stat the Warframe lacks warns", async ({ page }) => {
  await openBuilder(page, "inaros");
  await socketShard(page, "Shard 1", "Azure", "+150 Shield Capacity");
  await expect(panel(page)).toContainText("Inaros has no Shields");
});

test("Clear build empties every slot after confirming", async ({ page }) => {
  await equipMod(page, "Mod 1", "Vitality");
  await socketShard(page, "Shard 1", "Azure", "+150 Health");

  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Clear build" }).click();
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Vitality/);

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Clear build" }).click();
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/: empty/);
  await expect(slot(page, "Shard 1")).toHaveAccessibleName(/: empty/);
});
