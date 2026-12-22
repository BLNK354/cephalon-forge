import { expect, test } from "@playwright/test";
import {
  equipMod,
  newAccount,
  openBuilder,
  putInLoadout,
  save,
  signUp,
  uniqueName,
  waitForEditor,
} from "./helpers";

test("a loadout is made from saved builds, shared as a copy, and shows a deleted build", async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  await signUp(page, newAccount(uniqueName("Loki")));

  await openBuilder(page, "saryn-prime");
  await page.getByLabel("Build name").fill("Spores");
  await equipMod(page, "Mod 3", "Intensify");
  await save(page);

  await page.goto("/builder/weapon/braton-prime");
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Braton crit");
  await equipMod(page, "Mod 1", "Serration");
  await save(page);

  // Name a loadout, then choose a build for each piece.
  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Steel Path");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  const loadoutId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByRole("heading", { name: "Steel Path" })).toBeVisible();

  await putInLoadout(page, "Warframe", "Saryn Prime", "Spores");
  await putInLoadout(page, "Primary", "Braton Prime", "Braton crit");
  // A normal primary isn't a companion weapon.
  await expect(
    page
      .getByLabel("Companion weapon", { exact: true })
      .getByRole("option", { name: "Braton Prime" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share by link" })).toBeDisabled();
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(page.getByRole("link", { name: "Edit Braton crit in the builder" })).toHaveAttribute(
    "href",
    /\/builder\/weapon\/braton-prime\?build=.+&loadout=.+&slot=primary$/,
  );

  // Sharing copies each build.
  await page.getByRole("button", { name: "Share by link" }).click();
  await expect(page.getByRole("status")).toHaveText("Shared. Copy the link below.");
  await expect(page.getByRole("button", { name: "Update shared copy" })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/community/loadouts/${loadoutId}`);
  const article = visitor.getByRole("article");
  await expect(article.getByRole("heading", { name: "Steel Path", level: 1 })).toBeVisible();
  const warframe = article.getByRole("region", { name: "Spores" });
  await expect(warframe.getByText("Saryn Prime")).toBeVisible();
  await expect(warframe.getByText("Intensify")).toBeVisible();
  const primary = article.getByRole("region", { name: "Braton crit" });
  await expect(primary.getByText("Serration")).toBeVisible();

  // Deleting a build marks it missing in the loadout; the shared copy keeps it.
  await page.goto("/builds");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Braton crit" }).click();
  await expect(page.getByRole("button", { name: "Delete Braton crit" })).toHaveCount(0);
  await page.goto(`/loadouts/${loadoutId}`);
  await expect(page.getByText("Missing: this build was deleted.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Primary", { exact: true })).toHaveValue("");
  await visitor.reload();
  await expect(
    visitor.getByRole("region", { name: "Braton crit" }).getByText("Serration"),
  ).toBeVisible();

  // It can't be shared again until the missing build is replaced.
  await page.getByRole("button", { name: "Update shared copy" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "the Primary build was deleted" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear the Primary slot" }).click();
  await page.getByRole("button", { name: "Save loadout" }).click();
  await expect(page.getByRole("status")).toContainText("Saved.");
  await expect(async () => {
    // There's a short wait between shares.
    await page.getByRole("button", { name: "Update shared copy" }).click();
    await expect(page.getByRole("status")).toHaveText("The shared copy now matches your builds.", {
      timeout: 2_000,
    });
  }).toPass({ timeout: 25_000 });
  await visitor.reload();
  await expect(visitor.getByRole("region", { name: "Spores" })).toBeVisible();
  await expect(visitor.getByRole("region", { name: "Braton crit" })).toHaveCount(0);

  // Stopping sharing ends the link.
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByRole("status")).toContainText("No longer shared");
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "This loadout isn't shared" })).toBeVisible();

  // The list shows it; deleting it leaves the builds.
  await page.goto("/loadouts");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete Steel Path" }).click();
  await expect(page.getByText("No loadouts yet.", { exact: false })).toBeVisible();
  await page.goto("/builds");
  await expect(page.getByRole("button", { name: "Delete Spores" })).toBeVisible();
});

test("a slot offers every item, opens the builder, and the saved build comes back to it", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signUp(page, newAccount(uniqueName("Gauss")));
  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Speed run");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  const loadoutId = new URL(page.url()).pathname.split("/").pop()!;

  // Any Warframe can be picked, even with no saved builds yet.
  await page.getByLabel("Warframe", { exact: true }).selectOption({ label: "Gauss Prime" });
  await expect(page.getByLabel("Warframe build", { exact: true })).toHaveValue("");
  await page.getByRole("link", { name: "New Gauss Prime build" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/builder/gauss-prime\\?loadout=${loadoutId}&slot=warframe$`),
  );
  await waitForEditor(page);
  await expect(page.getByText("Save the build to put it in the loadout.")).toBeVisible();
  await page.getByLabel("Build name").fill("Sprint");
  await equipMod(page, "Mod 3", "Intensify");
  await save(page);
  // Saving keeps where the builder was opened from.
  await expect(page).toHaveURL(/&loadout=.+&slot=warframe$/);
  await page.getByRole("link", { name: /Back to loadout with this build/ }).click();

  await expect(page).toHaveURL(new RegExp(`/loadouts/${loadoutId}$`));
  await expect(page.getByRole("status")).toHaveText('Added "Sprint" to the Warframe slot.');
  await expect(
    page.getByLabel("Warframe build", { exact: true }).locator("option:checked"),
  ).toHaveText("Sprint");
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  // Editing it from the loadout comes back the same way.
  await page.getByRole("link", { name: "Edit Sprint in the builder" }).click();
  await expect(page).toHaveURL(/\/builder\/gauss-prime\?build=.+&loadout=.+&slot=warframe$/);
  await waitForEditor(page);
  await page.getByLabel("Build name").fill("Sprint fast");
  await save(page);
  await page.getByRole("link", { name: /Back to loadout with this build/ }).click();
  await expect(page.getByRole("status")).toHaveText('"Sprint fast" is in the Warframe slot.');
  await expect(
    page.getByLabel("Warframe build", { exact: true }).locator("option:checked"),
  ).toHaveText("Sprint fast");
});

test("a typed request makes a whole loadout for one goal, which shows notes and can be compared", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signUp(page, newAccount(uniqueName("Rhino")));

  await page.goto("/loadouts");
  await page.getByRole("link", { name: "Make a loadout for a goal" }).click();
  await expect(page).toHaveURL(/\/loadouts\/make$/);

  // The AI (a word-matching stand-in in tests) only fills in the choices.
  await page
    .getByLabel("Describe the loadout")
    .fill("Steel Path loadout for Saryn Prime with Braton Prime and Orthos Prime, 2 forma");
  await page.getByRole("button", { name: "Read my request" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Read." })).toBeVisible();
  await expect(page.getByLabel("Goal")).toHaveValue("survival");
  await expect(page.getByLabel("Most Forma per build")).toHaveValue("2");
  await expect(page.getByLabel("Warframe", { exact: true })).toHaveValue("saryn-prime");
  await expect(page.getByLabel("Primary", { exact: true })).toHaveValue("braton-prime");
  await expect(page.getByLabel("Melee", { exact: true })).toHaveValue("orthos-prime");
  await expect(page.getByLabel("Secondary", { exact: true })).toHaveValue("");

  // Each piece is made for its own goal, with why.
  await page.getByRole("button", { name: "Make loadout" }).click();
  const made = page.getByRole("region", { name: "The made loadout" });
  await expect(made.getByRole("listitem")).toHaveCount(3, { timeout: 30_000 });
  await expect(made.getByRole("heading", { name: /Warframe: Saryn Prime · Tank/ })).toBeVisible();
  await expect(made.getByText("Tank: the most Health", { exact: false })).toBeVisible();
  await expect(
    made.getByRole("heading", { name: /Primary: Braton Prime · Sustained damage/ }),
  ).toBeVisible();

  // Saving keeps each build and the loadout, which shows how they work together.
  await expect(page.getByRole("textbox", { name: "Loadout name" })).toHaveValue(
    "Saryn Prime Survival loadout",
  );
  await page.getByRole("button", { name: "Save the builds and loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "Saryn Prime Survival loadout" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Primary", exact: true })).toHaveValue(/.+/);
  const together = page.getByRole("region", { name: "How the pieces work together" });
  await expect(together.getByRole("rowheader", { name: "Primary Braton Prime" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(together.getByText("Aura:", { exact: false })).toBeVisible();
  await expect(together.getByText("Notes, not scores", { exact: false })).toBeVisible();
  // Each weapon's lean is a note with its reason.
  await expect(
    together
      .getByRole("list", { name: "Loadout notes" })
      .getByText("Braton Prime leans on", { exact: false }),
  ).toBeVisible();

  // Comparing it with a second, empty loadout.
  await page.goto("/loadouts");
  await page.getByLabel("New loadout name").fill("Bare");
  await page.getByRole("button", { name: "Create loadout" }).click();
  await expect(page).toHaveURL(/\/loadouts\/[^/]+$/);
  await page.goto("/loadouts");
  await page.getByRole("link", { name: "Compare two loadouts" }).click();
  await expect(page).toHaveURL(/\/loadouts\/compare/);
  await page.getByLabel("Loadout A").selectOption({ label: "Saryn Prime Survival loadout" });
  await page.getByLabel("Loadout B").selectOption({ label: "Bare" });
  const table = page.getByRole("table");
  const warframeRow = table.getByRole("row", { name: /^Warframe/ });
  await expect(warframeRow.getByText("Saryn Prime", { exact: true })).toBeVisible();
  await expect(warframeRow.getByText("None")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Notes for Bare" }).getByText("No builds chosen yet."),
  ).toBeVisible();
});
