import { expect, type Page, test } from "@playwright/test";
import {
  closeWelcome,
  menuLink,
  newAccount,
  save,
  signUp,
  uniqueName,
  waitForEditor,
  putInLoadout,
} from "./helpers";

/** A select by its label. By role, because Next can keep a hidden copy of the page. */
function select(page: Page, label: string) {
  return page.getByRole("combobox", { name: new RegExp(`^${label}\\b`) });
}

const escape = (s: string) => s.replace(/[()]/g, "\\$&");

/** Picks a Plexus slot's card, then a mod card from the collection. */
async function equip(page: Page, slot: string, mod: string) {
  await page.getByRole("button", { name: new RegExp(`^${escape(slot)}:`) }).click();
  await expect(page.getByRole("region", { name: `${slot} slot` })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`^${mod},`) }).click();
}

/** A Plexus slot's card, which reads out the mod in it. */
function slotCard(page: Page, slot: string) {
  return page.getByRole("button", { name: new RegExp(`^${escape(slot)}:`) });
}

/** A number input by its label. */
function numberInput(page: Page, label: string) {
  return page.getByRole("spinbutton", { name: new RegExp(`^${label}`) });
}

/** A number in a stat list, e.g. `stat(page, "Stats", "Hull")`. */
function stat(page: Page, region: string | RegExp, label: string) {
  return page.getByRole("region", { name: region }).getByText(label, { exact: true }).locator("..");
}

test("a Railjack counts plain Plexus mods, typed-in components and turret damage", async ({
  page,
}) => {
  await page.goto("/");
  await closeWelcome(page);
  await (await menuLink(page, "Arsenal", "Railjack")).click();
  await expect(page).toHaveURL("/builder/railjack/railjack");
  await waitForEditor(page);
  const plexus = page.getByRole("region", { name: "Plexus: integrated mods" });
  await expect(plexus).toContainText("0 / 60");

  // Hyperstrike in the Madurai slot: 15 drain, halved to 8. It's a plain bonus, so it counts.
  await equip(page, "Integrated 2", "Hyperstrike");
  await expect(plexus).toContainText("8 / 60");
  await expect(slotCard(page, "Integrated 2")).toHaveAccessibleName(
    /^Integrated 2: Hyperstrike rank 5/,
  );
  await expect(page.getByRole("region", { name: "Integrated 2 slot" })).toContainText(
    "+75% Turret Damage (counted)",
  );
  // Onslaught Matrix's bonuses all have a condition: shown, not counted.
  await equip(page, "Aura", "Onslaught Matrix");
  await expect(plexus).toContainText("8 / 67");
  await expect(page.getByRole("region", { name: "Aura slot" })).toContainText(
    "(not in the numbers)",
  );

  // A house part's roll is typed in, inside its range.
  await select(page, "Plating").selectOption({ label: "Zetki Plating Mk III" });
  await numberInput(page, "Hull").fill("4800");
  await numberInput(page, "Armor").fill("2938");
  await expect(stat(page, "Stats", "Hull")).toContainText("4,800");
  await expect(stat(page, "Stats", "Effective hull")).toContainText("51,808");

  // (325 + 439) × 1.75 Turret Damage, averaged over crits, 15 shots a second.
  await select(page, "Pilot turret").selectOption({ label: "Zetki Carcinnox Mk IV" });
  await expect(
    stat(page, /^Pilot turret: Zetki Carcinnox Mk IV/, "Per second, before heat"),
  ).toContainText("23,264");

  // A roll outside the range is an error.
  await numberInput(page, "Hull").fill("5000");
  await expect(page.getByRole("region", { name: "Validation" })).toContainText(
    "hull rolls between 3600 and 4800",
  );
  // No build maker for the Railjack, and it says why.
  await expect(page.getByRole("region", { name: "No build maker" })).toBeVisible();
});

test("a Railjack build saves, opens from My builds and goes in a loadout", async ({ page }) => {
  test.setTimeout(120_000);
  await signUp(page, newAccount(uniqueName("Pilot")));
  await page.goto("/builder/railjack/railjack");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Turret boat");
  await equip(page, "Integrated 2", "Hyperstrike");
  await equip(page, "Battle (Super)", "Void Hole");
  await select(page, "Ordnance").selectOption({ label: "Tycho Seeker Mk III" });
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/railjack/railjack?build=${id}`);

  await page.goto("/builds");
  const link = page.getByRole("link", { name: /^Turret boat/ });
  await expect(link).toContainText("Railjack");
  await link.click();
  await expect(page).toHaveURL(`/builder/railjack/railjack?build=${id}`);
  await expect(slotCard(page, "Integrated 2")).toHaveAccessibleName(/^Integrated 2: Hyperstrike/);
  await expect(slotCard(page, "Battle (Super)")).toHaveAccessibleName(
    /^Battle \(Super\): Void Hole/,
  );
  await expect(select(page, "Ordnance")).toHaveValue("tycho-seeker-mk-iii");

  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Void Storm");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await putInLoadout(page, "Railjack", "Railjack", "Turret boat");
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(page.getByRole("link", { name: "Edit Turret boat in the builder" })).toHaveAttribute(
    "href",
    new RegExp(`^/builder/railjack/railjack\\?build=${id}&loadout=`),
  );
});
