import { expect, test, type Page } from "@playwright/test";
import {
  equipArcane,
  equipMod,
  fillSignInForm,
  newAccount,
  openBuilder,
  save,
  signUp,
  slot,
  socketShard,
  waitForEditor,
} from "./helpers";

const FIRESTORE =
  "http://127.0.0.1:8080/v1/projects/demo-cephalon-forge/databases/(default)/documents";

test("accounts: wrong password, sign in, sign out", async ({ page }) => {
  const account = await signUp(page);
  await expect(page.getByText("No saved builds yet.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("to see your saved builds.")).toBeVisible();

  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  // Next keeps visited pages in memory; the form must not keep the password.
  await expect(page.getByLabel("Password")).toHaveValue("");
  await fillSignInForm(page, { ...account, password: "not-the-password" });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();

  await fillSignInForm(page, account);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/builds");
});

test("a build survives saving, reloading, editing, copying and deleting", async ({ page }) => {
  await signUp(page);
  await openBuilder(page, "saryn-prime");
  await page.getByLabel("Build name").fill("Spore test");
  await page.getByLabel("Orokin Reactor").uncheck();
  await equipMod(page, "Mod 3", "Intensify");
  await equipArcane(page, "Arcane 2", "Arcane Grace");
  await socketShard(
    page,
    "Shard 4",
    "Violet",
    "+10% Ability Damage on enemies affected by Electricity Status",
  );
  const id = await save(page);

  await page.reload();
  await expect(slot(page, "Mod 3")).toHaveAccessibleName(/Intensify rank 5/);
  await expect(slot(page, "Arcane 2")).toHaveAccessibleName(/Arcane Grace rank 5/);
  await expect(slot(page, "Shard 4")).toHaveAccessibleName(/Violet Archon Shard/);
  await expect(page.getByLabel("Build name")).toHaveValue("Spore test");
  await expect(page.getByLabel("Orokin Reactor")).not.toBeChecked();

  await page.getByLabel("Build name").fill("Spore test 2");
  expect(await save(page)).toBe(id);
  await page.getByRole("button", { name: "Save as copy" }).click();
  await expect(page).not.toHaveURL(new RegExp(id));
  await expect(page.getByLabel("Build name")).toHaveValue("Spore test 2 (copy)");

  await page.goto("/builds");
  await expect(page.getByRole("listitem").filter({ hasText: "Spore test 2" })).toHaveCount(2);
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Spore test 2 (copy)" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Spore test 2" })).toHaveCount(1);

  await page.getByRole("link", { name: /Spore test 2/ }).click();
  await expect(slot(page, "Mod 3")).toHaveAccessibleName(/Intensify/);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL("/builds");
  await expect(page.getByText("No saved builds yet.")).toBeVisible();
});

test("a build with problems is saved as a draft", async ({ page }) => {
  await signUp(page);
  await openBuilder(page, "saryn-prime");
  await page.getByLabel("Orokin Reactor").uncheck();
  await equipMod(page, "Mod 5", "Umbral Intensify");
  await equipMod(page, "Mod 6", "Umbral Vitality");
  await page.getByRole("button", { name: "Save build" }).click();
  await expect(page.getByText("Saved as a draft. It still has problems to fix.")).toBeVisible();
  await page.goto("/builds");
  await expect(page.getByText(/Draft · 1 problem/)).toBeVisible();
});

test("another account can't open someone's build", async ({ page, browser }) => {
  await signUp(page);
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Vitality");
  const id = await save(page);

  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(`/builder/saryn-prime?build=${id}`);
  await expect(other.getByText("to open this saved build.")).toBeVisible();
  await signUp(other, newAccount());
  await other.goto(`/builder/saryn-prime?build=${id}`);
  await expect(other.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(slot(other, "Mod 1")).toHaveAccessibleName(/: empty/);
  await context.close();
});

test("a build saved with older game data opens with a notice and can be updated", async ({
  page,
  request,
}) => {
  await signUp(page);
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Vitality");
  const id = await save(page);

  // Turn it into what V0.1 saved before arcanes and shards. "owner" skips rules in the emulator.
  const res = await request.patch(
    `${FIRESTORE}/builds/${id}?updateMask.fieldPaths=gameDataVersion&updateMask.fieldPaths=calculationVersion`,
    {
      headers: { Authorization: "Bearer owner" },
      data: {
        fields: {
          gameDataVersion: { stringValue: "v1" },
          calculationVersion: { stringValue: "0.2.0" },
        },
      },
    },
  );
  expect(res.ok()).toBe(true);

  await page.reload();
  await expect(page.getByRole("note")).toContainText("Saved with data release v1");
  await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Vitality/);
  await waitForEditor(page);
  await socketShard(page, "Shard 1", "Azure", "+150 Armor");
  await save(page);
  await expect(page.getByRole("note")).toHaveCount(0);
});

test("signing in from the builder returns to it", async ({ page }) => {
  await openBuilder(page, "inaros");
  await page.getByRole("link", { name: "Sign in to save" }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await signUp(page, newAccount(), "/builder/inaros");
  await expect(page.getByRole("button", { name: "Save build" })).toBeVisible();
});

// Next keeps recently visited pages (and their state) in memory. These use in-app
// links, because a full page load would hide the problem.
test.describe("editor state after leaving the page", () => {
  async function newSarynBuild(page: Page) {
    await page.getByRole("banner").getByRole("link", { name: "My builds" }).click();
    await page.getByRole("link", { name: "New build" }).click();
    // My builds also has a "Saryn Prime" link (the saved build), so wait until it's gone.
    await expect(page).toHaveURL("/builder");
    await expect(page.getByRole("heading", { name: "New build" })).toBeVisible();
    await page.getByRole("link", { name: "Saryn Prime Prime", exact: true }).click();
    await expect(page).toHaveURL("/builder/saryn-prime");
  }

  test("a new build for the same Warframe doesn't reuse the saved one", async ({ page }) => {
    await signUp(page);
    await openBuilder(page, "saryn-prime");
    await equipMod(page, "Mod 1", "Vitality");
    await save(page);
    await equipMod(page, "Mod 2", "Intensify"); // leave it with unsaved changes too

    await newSarynBuild(page);
    await expect(page.getByRole("button", { name: "Save build" })).toBeVisible();
    await expect(slot(page, "Mod 1")).toHaveAccessibleName(/: empty/);
    await expect(page.getByText("Not saved yet")).toBeVisible();
  });

  test("the editor is usable again after deleting a build", async ({ page }) => {
    await signUp(page);
    await openBuilder(page, "saryn-prime");
    await equipMod(page, "Mod 1", "Vitality");
    await save(page);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL("/builds");

    await newSarynBuild(page);
    await expect(slot(page, "Mod 1")).toHaveAccessibleName(/: empty/);
    await expect(page.getByRole("button", { name: "Save build" })).toBeEnabled();
  });

  test("signing out removes the saved build from the screen", async ({ page }) => {
    await signUp(page);
    await openBuilder(page, "saryn-prime");
    await equipMod(page, "Mod 1", "Vitality");
    await save(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByText("to open this saved build.")).toBeVisible();
    await expect(slot(page, "Mod 1")).toHaveAccessibleName(/: empty/);
  });

  test("an unsaved build survives signing in", async ({ page }) => {
    await openBuilder(page, "saryn-prime");
    await equipMod(page, "Mod 1", "Vitality");
    await page.getByRole("link", { name: "Sign in to save" }).click();
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    await signUp(page, newAccount(), "/builder/saryn-prime");
    await expect(slot(page, "Mod 1")).toHaveAccessibleName(/Vitality/);
    await save(page);
  });
});
