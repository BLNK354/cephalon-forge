import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { equipMod, newAccount, save, signUp, slot, uniqueName, waitForEditor } from "./helpers";

const dialog = (page: Page) => page.getByRole("dialog");
const side = (page: Page, letter: "A" | "B") =>
  page.getByRole("region", { name: `Build ${letter}`, exact: true });
const cells = (page: Page, stat: string) =>
  page.getByRole("row", { name: new RegExp(`^${stat}`) }).getByRole("cell");

/** A saved Braton Prime build with Serration, and Point Strike when `crit`. */
async function bratonBuild(page: Page, name: string, crit: boolean): Promise<string> {
  await page.goto("/builder/weapon/braton-prime");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill(name);
  await page.getByLabel("Orokin Catalyst").check();
  await equipMod(page, "Mod 1", "Serration");
  if (crit) await equipMod(page, "Mod 2", "Point Strike");
  return save(page);
}

test("a weapon build is shared, found, copied, remixed and compared", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const author = uniqueName("Ash");
  const word = `zw${randomUUID().slice(0, 8)}`;
  await signUp(page, newAccount(author));
  const id = await bratonBuild(page, `${word} crit`, true);

  // Weapon builds have weapon goals.
  await page.getByRole("button", { name: "Share" }).click();
  const goal = dialog(page).getByLabel("Goal");
  await expect(goal.getByRole("option", { name: "Nuke" })).toHaveCount(0);
  await goal.selectOption("Critical hits");
  await dialog(page).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(page).getByText("Your build is shared.")).toBeVisible();

  // Anyone finds it on the Community page, filtered by equipment.
  const visitor = await (await browser.newContext()).newPage();
  const card = visitor.getByRole("link", { name: `${word} crit` });
  await visitor.goto(`/community?q=${word}`);
  await expect(card).toBeVisible();
  await expect(
    visitor.getByRole("listitem").filter({ has: card }).first().getByText("Braton Prime · Primary"),
  ).toBeVisible();
  const search = visitor.getByRole("search");
  await search.getByLabel("Equipment").selectOption("Primary");
  await expect(visitor).toHaveURL(/kind=primary/);
  // Weapon goals only, and no Warframe menu.
  await expect(search.getByLabel("Warframe", { exact: true })).toHaveCount(0);
  await search.getByLabel("Goal").selectOption("Critical hits");
  await expect(visitor).toHaveURL(/goal=critical/);
  await expect(card).toBeVisible();
  await search.getByLabel("Equipment").selectOption("Melee");
  await expect(visitor.getByText(/^No builds match/)).toBeVisible();
  // Melee has the same goals, so the goal stays.
  await expect(visitor).toHaveURL(/goal=critical/);

  // Choosing a Warframe means Warframe builds; "Everything" lets go of it again.
  await search.getByLabel("Goal").selectOption("");
  await search.getByLabel("Equipment").selectOption("Warframe");
  await search.getByLabel("Warframe", { exact: true }).selectOption("Saryn");
  await expect(visitor).toHaveURL(/warframe=/);
  await expect(card).toHaveCount(0);
  await search.getByLabel("Equipment").selectOption("Everything");
  await expect(visitor).not.toHaveURL(/warframe=/);
  await expect(card).toBeVisible();

  // Its page, recalculated on the server.
  await visitor.goto(`/community/${id}`);
  const article = visitor.getByRole("article");
  await expect(article.getByRole("heading", { name: `${word} crit` })).toBeVisible();
  await expect(article.getByRole("link", { name: "Braton Prime" })).toHaveAttribute(
    "href",
    "/weapons/braton-prime",
  );
  const slots = article.getByRole("region", { name: "Mods and arcanes" });
  await expect(slots.getByText("Serration")).toBeVisible();
  await expect(slots.getByText("Point Strike")).toBeVisible();
  await expect(article.getByRole("heading", { name: "Arsenal stats" })).toBeVisible();
  await expect(article.getByText("the author's goal")).toBeVisible();

  // Copying it credits the original.
  await visitor.getByRole("link", { name: "Sign in to copy or report" }).click();
  await expect(visitor).toHaveURL(/\/sign-in\?next=/);
  await signUp(visitor, undefined, `/community/${id}`);
  await visitor.getByRole("button", { name: "Copy to my builds" }).click();
  await expect(visitor).toHaveURL(/\/builder\/weapon\/braton-prime\?build=/);
  await expect(slot(visitor, "Mod 2")).toHaveAccessibleName(/Point Strike/);
  const copyId = new URL(visitor.url()).searchParams.get("build")!;
  expect(copyId).not.toBe(id);

  // A remix opens unsaved, and says whose build it came from.
  await visitor.goto(`/community/${id}`);
  await visitor.getByRole("link", { name: "Remix" }).click();
  await expect(visitor).toHaveURL(`/builder/weapon/braton-prime?remix=${id}`);
  await expect(visitor.getByRole("note")).toContainText(`Remixing ${word} crit by ${author}`);
  await expect(visitor.getByLabel("Build name")).toHaveValue(`${word} crit (remix)`);
  await expect(slot(visitor, "Mod 1")).toHaveAccessibleName(/Serration/);

  // Compared with a saved build of the same kind, picked from the visitor's own.
  const plain = await bratonBuild(visitor, `${word} plain`, false);
  await visitor.goto(`/community/${id}`);
  await visitor.getByRole("link", { name: "Compare", exact: true }).click();
  await expect(side(visitor, "A").getByRole("link", { name: `${word} crit` })).toBeVisible();
  await expect(side(visitor, "B").getByText("Your saved primary weapon builds")).toBeVisible();
  await side(visitor, "B")
    .getByRole("link", { name: new RegExp(`^${word} plain`) })
    .click();
  await expect(visitor).toHaveURL(new RegExp(`b=my\\.${plain}`));
  // B has no Point Strike: less critical chance, shown in red for A.
  await expect(cells(visitor, "Critical chance").last()).toHaveText(/^−/);
  const mods = visitor.getByRole("region", { name: "Mods" });
  await expect(mods.getByText("Point Strike")).toBeVisible();
  await expect(mods.getByRole("listitem").filter({ hasText: "Serration" })).toHaveCount(1);

  // A Warframe build can't be compared with a weapon build.
  await visitor.goto(`/builder/saryn-prime`);
  await waitForEditor(visitor);
  await visitor.getByLabel("Build name").fill(`${word} saryn`);
  const saryn = await save(visitor);
  await visitor.goto(`/compare?a=${id}&b=my.${saryn}`);
  await expect(visitor.getByText(/Only builds of the same kind can be compared/)).toBeVisible();
});
