import { expect, type Page, test } from "@playwright/test";
import { newAccount, save, signUp, uniqueName, waitForEditor, putInLoadout } from "./helpers";

/**
 * A select by its label. By role, because Next can keep a hidden copy of the page.
 */
function select(page: Page, label: string) {
  return page.getByRole("combobox", { name: new RegExp(`^${label}\\b`) });
}

/** A number in a stat list, e.g. `stat(page, "Amp energy", "Energy")`. */
function stat(page: Page, region: string, label: string) {
  return page.getByRole("region", { name: region }).getByText(label, { exact: true }).locator("..");
}

test("an Amp counts its brace, Madurai and Amp arcanes, and the maker beats it", async ({
  page,
}) => {
  await page.goto("/operator");
  await page.getByRole("link", { name: /^Raplak Amp/ }).click();
  await expect(page).toHaveURL("/builder/amp/raplak-prism");
  await waitForEditor(page);
  await expect(page.getByRole("region", { name: /^First fire: Raplak Prism/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /^Second fire: / })).toBeVisible();

  // Clapkra adds 40 energy; Madurai's passives add 40% more and 60% faster recharging.
  await select(page, "Brace").selectOption({ label: "Clapkra Brace" });
  await expect(stat(page, "Amp energy", "Energy")).toContainText("140");
  await select(page, "Focus school").selectOption({ label: "Madurai" });
  await expect(stat(page, "Amp energy", "Energy")).toContainText("196");
  await expect(stat(page, "Amp energy", "Recharge")).toContainText("48/s");

  // Amp arcanes are counted; Operator arcanes are shown as text only.
  await select(page, "Amp arcane 1").selectOption({ label: "Virtuos Strike" });
  await expect(page.getByRole("region", { name: "Arcanes" })).toContainText("(counted)");
  await select(page, "Operator arcane 1").selectOption({ label: "Magus Vigor" });
  await expect(page.getByRole("region", { name: "Arcanes" })).toContainText("(not in the numbers)");

  const maker = page.getByRole("region", { name: "Make the strongest Amp" });
  await maker.getByRole("button", { name: "Make it" }).click();
  await expect(maker.getByRole("status")).toContainText(/a second \(was [\d,]+\)\.$/);
  // It keeps the Focus school and Operator arcane.
  await expect(select(page, "Focus school")).toHaveValue("madurai");
  await expect(select(page, "Operator arcane 1")).toHaveValue("magus-vigor");
});

test("the Mote Amp comes built and has one fire", async ({ page }) => {
  await page.goto("/builder/amp/mote-prism");
  await waitForEditor(page);
  await expect(select(page, "Scaffold")).toBeDisabled();
  await expect(select(page, "Brace")).toBeDisabled();
  await expect(page.getByRole("region", { name: /^First fire: / })).toBeVisible();
  await expect(page.getByRole("region", { name: /^Second fire: / })).toHaveCount(0);
});

test("an Amp build saves, opens from My builds and goes in a loadout", async ({ page }) => {
  test.setTimeout(120_000);
  await signUp(page, newAccount(uniqueName("Operator")));
  await page.goto("/builder/amp/shwaak-prism");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Shwaak eidolons");
  await select(page, "Scaffold").selectOption({ label: "Klebrik Scaffold" });
  await select(page, "Focus school").selectOption({ label: "Zenurik" });
  const id = await save(page);
  await expect(page).toHaveURL(`/builder/amp/shwaak-prism?build=${id}`);

  await page.goto("/builds");
  const link = page.getByRole("link", { name: /^Shwaak eidolons/ });
  await expect(link).toContainText("(Operator and Amp)");
  await link.click();
  await expect(page).toHaveURL(`/builder/amp/shwaak-prism?build=${id}`);
  await expect(select(page, "Scaffold")).toHaveValue(/klebrik/);
  await expect(select(page, "Focus school")).toHaveValue("zenurik");

  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Eidolon hunt");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await putInLoadout(page, "Operator and Amp", "Shwaak Amp", "Shwaak eidolons");
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(
    page.getByRole("link", { name: "Edit Shwaak eidolons in the builder" }),
  ).toHaveAttribute("href", new RegExp(`^/builder/amp/shwaak-prism\\?build=${id}&loadout=`));
});
