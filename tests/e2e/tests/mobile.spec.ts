import { expect, test } from "@playwright/test";
import { collection, equipMod, openBuilder, slot, socketShard } from "./helpers";

test("the builder works on a phone without sideways scrolling", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Vitality");
  await socketShard(page, "Shard 5", "Amber", "+25% Casting Speed");
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Vitality/);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  // Every collection tab is in view too.
  const tabs = collection(page).getByRole("group", { name: "Collection type" });
  expect(await tabs.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

test("cards can be dragged by touch, and a shard can be set from the collection", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "needs a touch screen");
  await openBuilder(page, "saryn-prime");
  await slot(page, "Mod 1").tap();
  await page.getByLabel("Add a mod").fill("vitality");

  const target = slot(page, "Mod 2");
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const card = collection(page).getByRole("button", { name: /^Vitality\b/ });
  const from = (await card.boundingBox())!;
  const to = (await target.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const x0 = from.x + from.width / 2;
  const y0 = from.y + from.height / 2;
  const x1 = to.x + to.width / 2;
  const y1 = to.y + to.height / 2;
  // Letting go over the collection must not equip into a slot hidden behind it.
  await send("touchStart", x0, y0);
  await page.waitForTimeout(350); // hold to pick up
  await send("touchMove", x0 + 5, y0 - 5);
  await send("touchEnd");
  // (Mod 1 is the selected slot, so a slow tap on the card may equip it there.)
  await page.waitForTimeout(200);
  await expect(page.getByRole("button", { name: /^Mod [2-8]: Vitality/ })).toHaveCount(0);
  if (await page.getByRole("button", { name: "Unequip Vitality" }).count()) {
    await page.getByRole("button", { name: "Unequip Vitality" }).dispatchEvent("click");
  }

  await send("touchStart", x0, y0);
  await page.waitForTimeout(350);
  for (let i = 1; i <= 10; i++) {
    await send("touchMove", x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10);
  }
  await send("touchEnd");
  await expect(target).toHaveAccessibleName(/: Vitality rank 10/);

  await collection(page).getByRole("button", { name: "Shards" }).tap();
  await collection(page).getByRole("button", { name: "Place Amber Archon Shard" }).tap();
  await collection(page).getByRole("button", { name: "+25% Casting Speed" }).tap();
  await expect(slot(page, "Shard 1")).toHaveAccessibleName(/Amber/);
});
