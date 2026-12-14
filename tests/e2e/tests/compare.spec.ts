import { expect, test, type Page } from "@playwright/test";
import { equipMod, newAccount, openBuilder, save, signUp, uniqueName } from "./helpers";

const side = (page: Page, letter: "A" | "B") =>
  page.getByRole("region", { name: `Build ${letter}`, exact: true });

/** The cells of a row in the numbers table: A, B, and the difference. */
const cells = (page: Page, stat: string) =>
  page.getByRole("row", { name: new RegExp(`^${stat}`) }).getByRole("cell");

async function makeBuild(page: Page, warframe: string, name: string, mods: string[]) {
  await openBuilder(page, warframe);
  for (const [i, mod] of mods.entries()) await equipMod(page, `Mod ${i + 1}`, mod);
  await page.getByLabel("Build name").fill(name);
  return save(page);
}

test("two saved builds, and a shared one, are compared", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signUp(page, newAccount(uniqueName("Saryn")));
  const strong = await makeBuild(page, "saryn-prime", "Strong", ["Intensify", "Vitality"]);
  await makeBuild(page, "saryn-prime", "Wide", ["Stretch", "Vitality"]);

  // From My builds, picking the other one from the list.
  await page.goto("/builds");
  await page.getByRole("link", { name: "Compare Strong" }).click();
  await expect(side(page, "A").getByRole("link", { name: "Strong" })).toBeVisible();
  await side(page, "B").getByRole("link", { name: /^Wide/ }).click();
  await expect(cells(page, "Ability Strength")).toHaveText(["130%", "100%", "-30%"]);
  await expect(cells(page, "Ability Range")).toHaveText(["100%", "145%", "+45%"]);
  await expect(cells(page, "Health")).toContainText(["+100%", "+100%", "Same"]);
  const mods = page.getByRole("region", { name: "Mods" });
  await expect(mods.getByText("+30% Ability Strength")).toBeVisible();
  await expect(mods.getByRole("listitem").filter({ hasText: "Vitality" })).toHaveCount(1);

  await page.getByRole("link", { name: "Swap A and B" }).click();
  await expect(side(page, "A").getByRole("link", { name: "Wide" })).toBeVisible();
  await expect(cells(page, "Ability Strength")).toHaveText(["100%", "130%", "+30%"]);
  const privateLink = page.url();

  // Shared, anyone can compare it; the saved ones stay private.
  await page.goto(`/builder/saryn-prime?build=${strong}`);
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("dialog").getByText("Your build is shared.")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(privateLink);
  await expect(side(visitor, "A").getByText(/only its owner can open/)).toBeVisible();
  await expect(side(visitor, "A").getByRole("link", { name: "Sign in" })).toBeVisible();

  await visitor.goto(`/community/${strong}`);
  await visitor.getByRole("link", { name: "Compare", exact: true }).click();
  await expect(side(visitor, "A").getByRole("link", { name: "Strong" })).toBeVisible();
  const b = side(visitor, "B");
  await b.getByLabel("Link to a shared build").fill("not a link");
  await b.getByRole("button", { name: "Open" }).click();
  await expect(b.getByRole("alert")).toHaveText("Paste the link of a shared build.");
  await b.getByLabel("Link to a shared build").fill(`https://example.test/community/${strong}`);
  await b.getByRole("button", { name: "Open" }).click();
  await expect(b.getByRole("link", { name: "Strong" })).toBeVisible();
  await expect(visitor.getByText("Both builds use the same ones.")).toBeVisible();

  // Someone else's account can't open the private ones either.
  await signUp(visitor, newAccount());
  await visitor.goto(privateLink);
  await expect(side(visitor, "A").getByText(/isn't in your account/)).toBeVisible();

  // Another Warframe: ability stats still compare, health bonuses don't.
  await makeBuild(visitor, "rhino", "Tank", ["Vitality"]);
  await visitor.goto(`/compare?a=${strong}`);
  await side(visitor, "B").getByRole("link", { name: /^Tank/ }).click();
  await expect(cells(visitor, "Ability Strength")).toHaveText(["130%", "100%", "-30%"]);
  await expect(cells(visitor, "Health").last()).toHaveText("—");
});
