import { expect, test, type Page } from "@playwright/test";
import {
  equipMod,
  newAccount,
  openBuilder,
  save,
  signUp,
  slot,
  uniqueName,
  waitForEditor,
} from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog");

/** New account with a Saryn Prime build shared publicly as "Spore storm". */
async function shareNewBuild(page: Page, author: string): Promise<string> {
  await signUp(page, newAccount(author));
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Intensify");
  await page.getByLabel("Build name").fill("Spore storm");
  const id = await save(page);
  await page.getByRole("button", { name: "Share" }).click();
  await dialog(page).getByLabel("Goal").selectOption("Nuke");
  await dialog(page).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(page).getByText("Your build is shared.")).toBeVisible();
  return id;
}

test("a shared build is remixed, saved and credited", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const author = uniqueName("Saryn");
  const id = await shareNewBuild(page, author);

  // Anyone can start a remix, without an account. Nothing is saved yet.
  const other = await (await browser.newContext()).newPage();
  await other.goto(`/community/${id}`);
  await other.getByRole("link", { name: "Remix" }).click();
  await expect(other).toHaveURL(`/builder/saryn-prime?remix=${id}`);
  const banner = other.getByRole("note").filter({ hasText: /^Remixing/ });
  await expect(banner).toContainText(`Remixing Spore storm by ${author}.`);
  await expect(banner).toContainText("Nothing is saved until you save it");
  await expect(slot(other, "Mod 1")).toHaveAccessibleName(/Intensify/);
  await expect(other.getByLabel("Build name")).toHaveValue("Spore storm (remix)");

  // Changes stay through signing in, and saving makes the player's own build.
  await equipMod(other, "Mod 2", "Stretch");
  await other.getByRole("link", { name: "Sign in to save" }).click();
  await expect(other).toHaveURL(/\/sign-in\?next=/);
  await signUp(other, undefined, `/builder/saryn-prime?remix=${id}`);
  await waitForEditor(other);
  await expect(slot(other, "Mod 2")).toHaveAccessibleName(/Stretch/);
  const remixId = await save(other);
  expect(remixId).not.toBe(id);
  await expect(other.getByRole("note").filter({ hasText: /^Remix of/ })).toContainText(
    `Remix of Spore storm by ${author}. Saved as your own build.`,
  );
  // Compare with the original: the saved version, before it's shared.
  await other.getByRole("link", { name: "Compare with the original" }).click();
  await expect(other).toHaveURL(`/compare?a=${id}&b=my.${remixId}`);
  await expect(other.getByRole("table")).toBeVisible();
  await other.goBack();
  await waitForEditor(other);

  // Sharing it says it's a remix of the original, which is unchanged.
  await other.getByRole("button", { name: "Share" }).click();
  await dialog(other).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(other).getByText("Your build is shared.")).toBeVisible();
  await page.goto(`/community/${remixId}`);
  const credit = page.getByRole("article").getByText(/^Remix of/);
  await expect(credit).toContainText(`Spore storm by ${author}`);
  await credit.getByRole("link", { name: "Compare with the original" }).click();
  await expect(page).toHaveURL(`/compare?a=${id}&b=${remixId}`);
  await page.goto(`/community/${id}`);
  const slots = page.getByRole("region", { name: "Mods and arcanes" });
  await expect(slots.getByText("Intensify", { exact: true })).toBeVisible();
  await expect(slots.getByText("Stretch", { exact: true })).toHaveCount(0);

  // A remix link for another Warframe opens the right one; a missing build says so.
  await other.goto(`/builder/mesa?remix=${id}`);
  await expect(other).toHaveURL(`/builder/saryn-prime?remix=${id}`);
  await expect(other.getByRole("note").filter({ hasText: /^Remixing/ })).toBeVisible();
  await other.goto("/builder/saryn-prime?remix=not-a-build");
  await expect(other.getByRole("alert").filter({ hasText: "isn't shared any more" })).toBeVisible();
});

test("the remix panel replaces a missing mod and explains it", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const author = uniqueName("Saryn");
  await signUp(page, newAccount(author));
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Intensify");
  await equipMod(page, "Mod 2", "Stretch");
  await equipMod(page, "Mod 3", "Flow");
  await page.getByLabel("Build name").fill("Range storm");
  await save(page);
  await page.getByRole("button", { name: "Share" }).click();
  await dialog(page).getByLabel("Goal").selectOption("Nuke");
  await dialog(page).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(page).getByText("Your build is shared.")).toBeVisible();
  const id = new URL(page.url()).searchParams.get("build")!;

  const other = await (await browser.newContext()).newPage();
  await other.goto(`/builder/saryn-prime?remix=${id}`);
  const panel = other.getByRole("region", { name: "Remix Range storm" });
  await expect(panel).toBeVisible();
  // Starts from the original's goal and Forma.
  await expect(other.getByLabel("Goal", { exact: true })).toHaveValue("nuke");
  await expect(panel.getByLabel("Most Forma")).toHaveValue("0");

  // Marking a mod as missing replaces it, with the reason.
  await panel.getByLabel("Flow").check();
  await panel.getByRole("button", { name: "Remix for Nuke" }).click();
  const closest = panel.getByRole("list", { name: "Changes: Closest to the original" });
  await expect(closest).toContainText(/Flow → .+: you don't have it\./);
  await expect(panel.getByText(/^Score/).first()).toBeVisible();

  // Using it changes only the editor, and can be undone.
  await panel.getByRole("button", { name: "Use remix: Closest to the original" }).click();
  // Mods may move between slots; what matters is which are in the build.
  const equipped = (mod: string) =>
    other.getByRole("button", { name: new RegExp(`^(Aura|Exilus|Mod) \\d+: ${mod} rank`) });
  await expect(equipped("Flow")).toHaveCount(0);
  await expect(equipped("Intensify")).toHaveCount(1);
  await expect(equipped("Stretch")).toHaveCount(1);
  await panel.getByRole("button", { name: "Undo" }).click();
  await expect(slot(other, "Mod 3")).toHaveAccessibleName(/: Flow rank/);
});

// The server reads requests with a word-matching stand-in here (AI_FAKE), not the real AI.
test("a typed request steers the remix", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const id = await shareNewBuild(page, uniqueName("Saryn"));

  const other = await (await browser.newContext()).newPage();
  await signUp(other);
  await other.goto(`/builder/saryn-prime?remix=${id}`);
  const panel = other.getByRole("region", { name: "Remix Spore storm" });
  await expect(panel).toBeVisible();
  // One request box on the page: the remix panel's.
  const maker = other.getByRole("region", { name: "Make a whole build" });
  await expect(maker).toContainText("While remixing, describe what you want");
  await expect(other.getByLabel("Describe the build you want")).toHaveCount(1);

  await panel
    .getByLabel("Describe the build you want")
    .fill("Saryn Prime tank build, 1 forma, with vitality, no intensify");
  await panel.getByRole("button", { name: "Read my request" }).click();
  await panel.getByRole("button", { name: "Remix with these" }).click();

  await expect(panel).toContainText("Remixed from your typed request.");
  await expect(other.getByLabel("Goal", { exact: true })).toHaveValue("tank");
  await expect(panel.getByLabel("Most Forma")).toHaveValue("1");
  const closest = panel.getByRole("list", { name: "Changes: Closest to the original" });
  await expect(closest).toContainText(/Intensify.*: you asked to leave it out\./);
  await expect(closest).toContainText("Vitality");
});
