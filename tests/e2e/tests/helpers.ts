import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";

export interface Account {
  email: string;
  password: string;
}

/** A throwaway account; it only exists in the Auth emulator. */
export function newAccount(): Account {
  return { email: `e2e-${randomUUID()}@example.test`, password: randomUUID() };
}

export async function fillSignInForm(page: Page, account: Account) {
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
}

/** Creates an account through the form. Ends on `landing`. */
export async function signUp(
  page: Page,
  account = newAccount(),
  landing: string | RegExp = "/builds",
) {
  if (!page.url().includes("/sign-in")) await page.goto("/sign-in");
  const submit = page.getByRole("button", { name: "Create account", exact: true });
  // Clicks before React has hydrated are lost, so try until the form switches.
  await expect(async () => {
    if (!(await submit.isVisible())) {
      await page.getByRole("button", { name: "Create an account" }).click();
    }
    await expect(submit).toBeVisible({ timeout: 500 });
  }).toPass();
  await fillSignInForm(page, account);
  await submit.click();
  await expect(page).toHaveURL(landing);
  return account;
}

/** The save button or the sign-in link. Both only appear once the page is interactive. */
function saveEntry(page: Page): Locator {
  return page
    .getByRole("link", { name: "Sign in to save" })
    .or(page.getByRole("button", { name: /^Save (build|changes)$/ }));
}

export async function openBuilder(page: Page, warframeId: string) {
  await page.goto(`/builder/${warframeId}`);
  await waitForEditor(page);
}

export async function waitForEditor(page: Page) {
  await expect(saveEntry(page)).toBeVisible();
}

/** A slot card, e.g. `slot(page, "Mod 1")`. Its accessible name describes its content. */
export function slot(page: Page, label: string): Locator {
  return page.getByRole("button", { name: new RegExp(`^${label}: `) });
}

/** The side panel for the selected slot. */
export function panel(page: Page): Locator {
  return page.getByRole("region", { name: / slot$/ });
}

/** The cards that can go in the selected slot. */
export function collection(page: Page): Locator {
  return page.getByRole("region", { name: "Collection" });
}

export async function equipMod(page: Page, slotLabel: string, mod: string) {
  await slot(page, slotLabel).click();
  await page.getByLabel("Add a mod").fill(mod);
  await collection(page)
    .getByRole("button", { name: new RegExp(`^${mod}\\b`) })
    .click();
  await expect(slot(page, slotLabel)).toHaveAccessibleName(new RegExp(`: ${mod} rank`));
}

export async function equipArcane(page: Page, slotLabel: string, arcane: string) {
  await slot(page, slotLabel).click();
  await collection(page).getByRole("searchbox").fill(arcane);
  await collection(page)
    .getByRole("button", { name: new RegExp(`^${arcane}\\b`) })
    .click();
  await expect(slot(page, slotLabel)).toHaveAccessibleName(new RegExp(`: ${arcane} rank`));
}

export async function socketShard(page: Page, slotLabel: string, color: string, effect: string) {
  await slot(page, slotLabel).click();
  await panel(page).getByRole("button", { name: color, exact: true }).click();
  await panel(page).getByRole("button", { name: effect, exact: true }).click();
  await expect(slot(page, slotLabel)).toHaveAccessibleName(
    `${slotLabel}: ${color} Archon Shard, ${effect}`,
  );
}

/** Clicks save and returns the saved build's id. */
export async function save(page: Page): Promise<string> {
  await page.getByRole("button", { name: /^Save (build|changes)$/ }).click();
  await expect(page.getByText(/^Saved( as a draft.*)?\.$/)).toBeVisible();
  await expect(page).toHaveURL(/\?build=/);
  return new URL(page.url()).searchParams.get("build")!;
}
