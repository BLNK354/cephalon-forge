import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";

export interface Account {
  name: string;
  email: string;
  password: string;
}

const PROJECT = "projects/demo-cephalon-forge";
export const FIRESTORE = `http://127.0.0.1:8080/v1/${PROJECT}/databases/(default)/documents`;
export const AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
/** Skips the rules in the emulators. */
export const OWNER = { Authorization: "Bearer owner" };

export const uniqueName = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;

/** A throwaway account; it only exists in the Auth emulator. */
export function newAccount(name = uniqueName("Tenno")): Account {
  return { name, email: `e2e-${randomUUID()}@example.test`, password: randomUUID() };
}

export async function fillSignInForm(page: Page, account: Omit<Account, "name">) {
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
}

/** The latest code sent to an address. The emulator setup stores it instead of mailing it. */
export async function emailedCode(page: Page, email: string): Promise<string> {
  const res = await page.request.get(`${FIRESTORE}/testMail/${email}`, { headers: OWNER });
  expect(res.ok()).toBe(true);
  const { fields } = (await res.json()) as { fields: { code: { stringValue: string } } };
  return fields.code.stringValue;
}

export async function enterCode(within: Page | Locator, code: string) {
  await within.getByLabel("Verification code").fill(code);
  await within.getByRole("button", { name: "Verify", exact: true }).click();
}

/** Fills in and sends the sign-up form. */
export async function submitSignUp(page: Page, account: Account, repeat = account.password) {
  if (!page.url().includes("/sign-in")) await page.goto("/sign-in");
  const submit = page.getByRole("button", { name: "Create account", exact: true });
  // Clicks before React has hydrated are lost, so try until the form switches.
  await expect(async () => {
    if (!(await submit.isVisible())) {
      await page.getByRole("button", { name: "Create an account" }).click({ timeout: 500 });
    }
    await expect(submit).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByLabel("Profile name").fill(account.name);
  await fillSignInForm(page, account);
  await page.getByLabel("Repeat password").fill(repeat);
  await submit.click();
}

/** Creates a verified account through the form. Ends on `landing`. */
export async function signUp(
  page: Page,
  account = newAccount(),
  landing: string | RegExp = "/builds",
) {
  await submitSignUp(page, account);
  await expect(page.getByText(/^Enter the 6-digit code/)).toBeVisible();
  await enterCode(page, await emailedCode(page, account.email));
  await expect(page).toHaveURL(landing);
  return account;
}

/** Signs in to an account from before codes and names were part of signing up. */
export async function signInToOldAccount(page: Page): Promise<Omit<Account, "name">> {
  const { email, password } = newAccount();
  const made = await page.request.post(`${AUTH}/accounts:signUp?key=demo-api-key`, {
    data: { email, password },
  });
  expect(made.ok()).toBe(true);
  await page.goto("/sign-in");
  await expect(async () => {
    await fillSignInForm(page, { email, password });
    await page.getByRole("button", { name: "Sign in", exact: true }).click({ timeout: 500 });
    await expect(page.getByRole("button", { name: "Send code" })).toBeVisible({ timeout: 3_000 });
  }).toPass();
  return { email, password };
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

/** A link in one of the header's menus, e.g. `menuLink(page, "Account", "My builds")`. */
export async function menuLink(page: Page, menu: "Arsenal" | "Account", name: string) {
  await openMenu(page, menu);
  // Arsenal links also read out their hint, e.g. "Railjack Plexus, parts and turrets".
  return page.getByRole("banner").getByRole("link", { name: new RegExp(`^${name}(\\s|$)`) });
}

/** Signs out from the header's Account menu. */
export async function signOut(page: Page) {
  await openMenu(page, "Account");
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
}

/** Opens a header menu, clicking again if the page wasn't ready for the first click. */
async function openMenu(page: Page, menu: "Arsenal" | "Account") {
  const button = page.getByRole("banner").getByRole("button", { name: menu });
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass();
}

/** Closes the maker's note that the home page shows once per visit. */
export async function closeWelcome(page: Page) {
  const note = page.getByRole("dialog", { name: "Welcome, Tenno" });
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "Close" }).click();
  await expect(note).toBeHidden();
}

/** Puts a saved build in a loadout slot: first the item, then its build. */
export async function putInLoadout(page: Page, slotLabel: string, item: string, build: string) {
  await page.getByLabel(slotLabel, { exact: true }).selectOption({ label: item });
  await page.getByLabel(`${slotLabel} build`, { exact: true }).selectOption({ label: build });
}
