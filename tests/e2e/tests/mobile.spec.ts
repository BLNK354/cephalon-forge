import { expect, test } from "@playwright/test";
import { equipMod, openBuilder, slot, socketShard } from "./helpers";

test("the builder works on a phone without sideways scrolling", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Vitality");
  await socketShard(page, "Shard 5", "Amber", "+25% Casting Speed");
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Vitality/);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
