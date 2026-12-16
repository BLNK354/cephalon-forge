import { expect, test } from "@playwright/test";
import { openBuilder } from "./helpers";

test.use({ viewport: { width: 1440, height: 900 } });

test("moves panels between columns and keeps the layout", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  const stats = page.getByRole("region", { name: "Stats" });
  const slots = page.getByRole("region", { name: "Mod and arcane slots" });
  // Null while a panel isn't shown yet, so polling waits instead of failing.
  const statsLeftOfSlots = async () => {
    const [a, b] = [await stats.boundingBox(), await slots.boundingBox()];
    return a && b ? a.x < b.x : null;
  };
  await expect.poll(statsLeftOfSlots).toBe(false);
  // Until the page has loaded, the button doesn't answer yet, so try until arranging starts.
  const startArranging = () =>
    expect(async () => {
      await page.getByRole("button", { name: "Arrange panels" }).click();
      await expect(page.getByRole("button", { name: "Reset layout" })).toBeVisible({
        timeout: 1000,
      });
    }).toPass();

  await startArranging();
  await expect(stats).toBeHidden();
  await page.getByRole("button", { name: "Move Stats left" }).click();
  await page.getByRole("button", { name: "Move Stats left" }).click();
  await expect(page.getByRole("button", { name: "Move Stats left" })).toBeDisabled();
  await page.getByRole("button", { name: "Done arranging" }).click();

  await expect(stats).toBeVisible();
  await expect.poll(statsLeftOfSlots).toBe(true);

  await page.reload();
  await expect(stats).toBeVisible();
  await expect.poll(statsLeftOfSlots).toBe(true);

  await startArranging();
  await page.getByRole("button", { name: "Reset layout" }).click();
  await page.getByRole("button", { name: "Done arranging" }).click();
  await expect.poll(statsLeftOfSlots).toBe(false);
});
