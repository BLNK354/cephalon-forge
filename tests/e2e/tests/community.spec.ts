import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { equipMod, openBuilder, save, signUp, slot, type Account } from "./helpers";

const DOCS =
  "http://127.0.0.1:8080/v1/projects/demo-cephalon-forge/databases/(default)/documents/published";
const OOB = "http://127.0.0.1:9099/emulator/v1/projects/demo-cephalon-forge/oobCodes";

const dialog = (page: Page) => page.getByRole("dialog");

/** Asks for the verification email in the open window (or `within`) and follows its link. */
async function verifyEmail(page: Page, account: Account, within: Page | Locator = dialog(page)) {
  await within.getByRole("button", { name: "Send verification email" }).click();
  await expect(within.getByText(/^Sent to/)).toBeVisible();
  const { oobCodes } = (await (await page.request.get(OOB)).json()) as {
    oobCodes: { email: string; oobLink: string }[];
  };
  const link = oobCodes.findLast((c) => c.email === account.email)!.oobLink;
  expect((await page.request.get(link)).ok()).toBe(true);
  await within.getByRole("button", { name: "I've verified it" }).click();
}

const uniqueName = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;

/** New account with a saved Saryn Prime build, shared under `name`. Ends with the window open. */
async function shareNewBuild(page: Page, name: string, build = "Spore storm"): Promise<string> {
  const account = await signUp(page);
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Intensify");
  await page.getByLabel("Build name").fill(build);
  const id = await save(page);
  await page.getByRole("button", { name: "Share" }).click();
  await verifyEmail(page, account);
  await dialog(page).getByLabel("Public name").fill(name);
  await dialog(page).getByRole("button", { name: "Use this name" }).click();
  await dialog(page).getByLabel("Description").fill("Press 1, then 4.\nRepeat.");
  await dialog(page).getByLabel("Goal").selectOption("Nuke");
  await dialog(page).getByLabel("Made for").selectOption("Steel Path");
  await dialog(page).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(page).getByText("Your build is shared.")).toBeVisible();
  return id;
}

test("a build is shared, updated and unshared", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const author = uniqueName("Saryn");
  const id = await shareNewBuild(page, author);

  // Anyone with the link can open it, without an account.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/community/${id}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Spore storm");
  await expect(visitor.getByText(author)).toBeVisible();
  await expect(visitor.getByText("Press 1, then 4.")).toBeVisible();
  await expect(visitor.getByText("Steel Path", { exact: true })).toBeVisible();
  const slots = visitor.getByRole("region", { name: "Mods and arcanes" });
  await expect(slots.getByText("Intensify", { exact: true })).toBeVisible();
  await expect(visitor.getByRole("region", { name: "Stats" })).toContainText("130%");
  await expect(visitor.getByRole("link", { name: "Sign in to copy or report" })).toBeVisible();

  // Edits stay private until the author updates the shared copy.
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await equipMod(page, "Mod 2", "Stretch");
  await page.getByRole("button", { name: "Share" }).click();
  await expect(dialog(page).getByText("Save your changes first")).toBeVisible();
  await expect(dialog(page).getByRole("button", { name: "Update shared build" })).toBeDisabled();
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await save(page);
  await visitor.reload();
  await expect(slots.getByText("Intensify", { exact: true })).toBeVisible();
  await expect(slots.getByText("Stretch", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Share" }).click();
  await dialog(page)
    .getByRole("radio", { name: /Unlisted/ })
    .check();
  await expect(async () => {
    // There's a short wait between publishes.
    await dialog(page).getByRole("button", { name: "Update shared build" }).click();
    await expect(dialog(page).getByText("The shared build is up to date.")).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 25_000 });
  await visitor.reload();
  await expect(slots.getByText("Stretch", { exact: true })).toBeVisible();
  await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // My builds shows it's shared; the author's page offers editing, not reporting.
  await page.goto("/builds");
  await expect(page.getByText(author)).toBeVisible();
  await page.getByRole("link", { name: "Shared page of Spore storm" }).click();
  await expect(page.getByRole("button", { name: "Report" })).toHaveCount(0);
  await page.getByRole("link", { name: "Edit build" }).click();
  await expect(slot(page, "Mod 2")).toHaveAccessibleName(/Stretch/);

  await page.getByRole("button", { name: "Share" }).click();
  await dialog(page).getByRole("button", { name: "Stop sharing" }).click();
  await expect(dialog(page).getByText("No longer shared.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "This build isn't shared" })).toBeVisible();
});

test("another player reports a build; taken names are refused", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const author = uniqueName("Ash");
  const id = await shareNewBuild(page, author);

  const other = await (await browser.newContext()).newPage();
  await other.goto(`/community/${id}`);
  await other.getByRole("link", { name: "Sign in to copy or report" }).click();
  await expect(other).toHaveURL(/\/sign-in\?next=/);
  const account = await signUp(other, undefined, `/community/${id}`);
  await other.getByRole("button", { name: "Report" }).click();
  await verifyEmail(other, account);
  await dialog(other).getByRole("button", { name: "Send report" }).click();
  await expect(dialog(other).getByRole("alert")).toHaveText("Choose a reason.");
  await dialog(other).getByLabel("Misleading description").check();
  await dialog(other).getByRole("button", { name: "Send report" }).click();
  await expect(dialog(other).getByText("Thanks, your report is in.")).toBeVisible();

  // It's remembered, so the same player isn't asked again.
  await other.reload();
  await other.getByRole("button", { name: "Report" }).click();
  await expect(dialog(other).getByText("Thanks, your report is in.")).toBeVisible();

  await openBuilder(other, "ash");
  await save(other);
  await other.getByRole("button", { name: "Share" }).click();
  await dialog(other).getByLabel("Public name").fill(author.toUpperCase());
  await dialog(other).getByRole("button", { name: "Use this name" }).click();
  await expect(dialog(other).getByRole("alert")).toHaveText("That name is taken.");
});

test("deleting a saved build also removes its shared page", async ({ page }) => {
  test.setTimeout(60_000);
  const id = await shareNewBuild(page, uniqueName("Frost"));
  await page.goto("/builds");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Spore storm" }).click();
  await expect(page.getByText("No saved builds yet.")).toBeVisible();
  await page.goto(`/community/${id}`);
  await expect(page.getByRole("heading", { name: "This build isn't shared" })).toBeVisible();
});

test("a build is found by searching, copied and credited", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const author = uniqueName("Nova");
  const word = `zq${randomUUID().slice(0, 8)}`;
  const id = await shareNewBuild(page, author, `${word} nuke`);

  const other = await (await browser.newContext()).newPage();
  const card = other.getByRole("link", { name: `${word} nuke` });
  await other.goto("/community");
  const search = other.getByRole("search");
  // The beginning of a word is enough, and the Warframe's name counts too.
  await search.getByLabel("Search builds").fill(`${word.slice(0, 7).toUpperCase()} sary`);
  await search.getByLabel("Search builds").press("Enter");
  await expect(other).toHaveURL(/\/community\?q=/);
  await expect(card).toBeVisible();

  // Menus apply at once, and the address keeps them.
  await search.getByLabel("Goal").selectOption("Nuke");
  await expect(other).toHaveURL(/goal=nuke/);
  await search.getByLabel("Warframe", { exact: true }).selectOption("Saryn");
  await expect(other).toHaveURL(/warframe=/);
  await search.getByLabel("Forma").selectOption("No Forma");
  await expect(other).toHaveURL(/forma=0/);
  await search.getByLabel(/current game data/).check();
  await expect(other).toHaveURL(/current=1/);
  await other.reload();
  await expect(card).toBeVisible();
  await search.getByLabel("Made for").selectOption("Archon Hunts");
  await expect(other.getByText(/^No builds match/)).toBeVisible();
  await other.goBack();
  await expect(card).toBeVisible();
  await expect(search.getByLabel("Made for")).toHaveValue("");

  await card.click();
  await expect(other).toHaveURL(`/community/${id}`);
  await other.getByRole("link", { name: "Sign in to copy or report" }).click();
  await expect(other).toHaveURL(/\/sign-in\?next=/);
  const account = await signUp(other, undefined, `/community/${id}`);
  await other.getByRole("button", { name: "Copy to my builds" }).click();
  await expect(other).toHaveURL(/\/builder\/saryn-prime\?build=/);
  await expect(slot(other, "Mod 1")).toHaveAccessibleName(/Intensify/);

  // Sharing the copy credits the original, even after it's edited.
  await equipMod(other, "Mod 2", "Stretch");
  await save(other);
  const copyId = new URL(other.url()).searchParams.get("build")!;
  expect(copyId).not.toBe(id);
  await other.getByRole("button", { name: "Share" }).click();
  await verifyEmail(other, account);
  await dialog(other).getByLabel("Public name").fill(uniqueName("Mag"));
  await dialog(other).getByRole("button", { name: "Use this name" }).click();
  await dialog(other).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(other).getByText("Your build is shared.")).toBeVisible();
  await page.goto(`/community/${copyId}`);
  await expect(page.getByText(/^Based on/)).toContainText(`${word} nuke by ${author}`);
});

test("a player's page lists their public builds, a page at a time", async ({ page, request }) => {
  test.setTimeout(60_000);
  const author = uniqueName("Rhino");
  const id = await shareNewBuild(page, author);

  // 25 older copies and an unlisted one. "owner" skips rules in the emulator.
  const headers = { Authorization: "Bearer owner" };
  const { fields } = (await (await request.get(`${DOCS}/${id}`, { headers })).json()) as {
    fields: Record<string, object>;
  };
  const copy = async (n: number, extra: object) => {
    const key = `${id}-${n}`;
    const res = await request.patch(`${DOCS}/${key}`, {
      headers,
      data: {
        fields: {
          ...fields,
          id: { stringValue: key },
          name: { stringValue: `Copy ${n}` },
          updatedAt: { timestampValue: new Date(Date.UTC(2025, 0, 1 + n)).toISOString() },
          ...extra,
        },
      },
    });
    expect(res.ok()).toBe(true);
  };
  for (let n = 1; n <= 25; n++) await copy(n, {});
  await copy(26, { visibility: { stringValue: "unlisted" } });

  await page.goto(`/community/${id}`);
  await page.getByRole("link", { name: author }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(author);
  const cards = page.getByRole("main").getByRole("heading", { level: 3 });
  await expect(cards).toHaveCount(24);
  await expect(cards.first()).toHaveText("Spore storm");
  await expect(page.getByText("Copy 26")).toHaveCount(0);
  await page.getByRole("link", { name: "Older builds" }).click();
  await expect(cards).toHaveText(["Copy 2", "Copy 1"]);
  await expect(page.getByRole("link", { name: "Older builds" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to newest" }).click();
  await expect(cards).toHaveCount(24);

  await page.goto("/players/nobody-has-this-name");
  await expect(page.getByRole("heading", { name: "Player not found" })).toBeVisible();
});

test("the author name is chosen and changed on the profile page", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/profile");
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const account = await signUp(page, undefined, "/profile");
  await verifyEmail(page, account, page);
  const first = uniqueName("Mesa");
  await page.getByLabel("Public name").fill(first);
  await page.getByRole("button", { name: "Use this name" }).click();
  await expect(page.getByText(first, { exact: true })).toBeVisible();

  // Names can change once a minute, so age the first one. "owner" skips rules in the emulator.
  const headers = { Authorization: "Bearer owner" };
  const names = DOCS.replace(/published$/, "usernames");
  const { fields } = (await (
    await page.request.get(`${names}/${first.toLowerCase()}`, { headers })
  ).json()) as { fields: { uid: { stringValue: string } } };
  const profile = `${DOCS.replace(/published$/, "profiles")}/${fields.uid.stringValue}`;

  const second = uniqueName("Mirage");
  await page.getByRole("button", { name: "Change name" }).click();
  await page.getByLabel("Public name").fill(second);
  await page.getByRole("button", { name: "Use this name" }).click();
  await expect(page.getByText(/once a minute/)).toBeVisible();
  const aged = await page.request.patch(`${profile}?updateMask.fieldPaths=updatedAt`, {
    headers,
    data: { fields: { updatedAt: { timestampValue: "2025-01-01T00:00:00Z" } } },
  });
  expect(aged.ok()).toBe(true);
  await page.getByRole("button", { name: "Use this name" }).click();
  await expect(page.getByText(/^Saved\./)).toBeVisible();

  await page.getByRole("link", { name: "View public page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(second);
  await page.goto(`/players/${first}`);
  await expect(page.getByRole("heading", { name: "Player not found" })).toBeVisible();
});
