import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  AUTH,
  emailedCode,
  enterCode,
  equipMod,
  FIRESTORE,
  newAccount,
  openBuilder,
  OWNER,
  save,
  signInToOldAccount,
  signUp,
  slot,
  uniqueName,
} from "./helpers";

const DOCS = `${FIRESTORE}/published`;

const dialog = (page: Page) => page.getByRole("dialog");

async function uidOf(page: Page, email: string): Promise<string> {
  const res = await page.request.post(`${AUTH}/projects/demo-cephalon-forge/accounts:lookup`, {
    headers: OWNER,
    data: { email: [email] },
  });
  return ((await res.json()) as { users: { localId: string }[] }).users[0]!.localId;
}

/** Writes a document past the rules. */
async function seed(page: Page, path: string, fields: object) {
  const res = await page.request.patch(`${FIRESTORE}/${path}`, {
    headers: OWNER,
    data: { fields },
  });
  expect(res.ok()).toBe(true);
}

/** Asks for a code in the open window and enters it. */
async function verifyEmail(page: Page, email: string) {
  await dialog(page).getByRole("button", { name: "Send code" }).click();
  await expect(dialog(page).getByLabel("Verification code")).toBeVisible();
  await enterCode(dialog(page), await emailedCode(page, email));
}

/** New account with a saved Saryn Prime build, shared under `name`. Ends with the window open. */
async function shareNewBuild(page: Page, name: string, build = "Spore storm"): Promise<string> {
  await signUp(page, newAccount(name));
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Intensify");
  await page.getByLabel("Build name").fill(build);
  const id = await save(page);
  await page.getByRole("button", { name: "Share" }).click();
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
  const { email } = await signInToOldAccount(other);
  await other.goto(`/community/${id}`);
  await other.getByRole("button", { name: "Report" }).click();
  await verifyEmail(other, email);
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
  await signUp(other, undefined, `/community/${id}`);
  await other.getByRole("button", { name: "Copy to my builds" }).click();
  await expect(other).toHaveURL(/\/builder\/saryn-prime\?build=/);
  await expect(slot(other, "Mod 1")).toHaveAccessibleName(/Intensify/);

  // Sharing the copy credits the original, even after it's edited.
  await equipMod(other, "Mod 2", "Stretch");
  await save(other);
  const copyId = new URL(other.url()).searchParams.get("build")!;
  expect(copyId).not.toBe(id);
  await other.getByRole("button", { name: "Share" }).click();
  await dialog(other).getByRole("button", { name: "Publish" }).click();
  await expect(dialog(other).getByText("Your build is shared.")).toBeVisible();
  await page.goto(`/community/${copyId}`);
  await expect(page.getByRole("article").getByText(/^Based on/)).toContainText(
    `${word} nuke by ${author}`,
  );
});

test("a player's page lists their public builds, a page at a time", async ({ page, request }) => {
  test.setTimeout(60_000);
  const author = uniqueName("Rhino");
  const word = `zq${randomUUID().slice(0, 8)}`;
  const id = await shareNewBuild(page, author, `${word} storm`);

  // 25 older copies and an unlisted one. "owner" skips rules in the emulator.
  const headers = OWNER;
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
  for (let n = 1; n <= 25; n++) {
    await copy(n, { likeCount: { integerValue: String(Math.ceil(n / 5)) } });
  }
  await copy(26, { visibility: { stringValue: "unlisted" } });

  await page.goto(`/community/${id}`);
  await page.getByRole("link", { name: author }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(author);
  const cards = page.getByRole("main").getByRole("heading", { level: 3 });
  await expect(cards).toHaveCount(24);
  await expect(cards.first()).toHaveText(`${word} storm`);
  await expect(page.getByText("Copy 26")).toHaveCount(0);
  await page.getByRole("link", { name: "More builds" }).click();
  await expect(cards).toHaveText(["Copy 2", "Copy 1"]);
  await expect(page.getByRole("link", { name: "More builds" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to first page" }).click();
  await expect(cards).toHaveCount(24);

  // Sorted by likes, then by date among equals, also across pages.
  await page.goto(`/community?q=${word}&sort=popular`);
  await expect(cards).toHaveCount(24);
  await expect(cards.nth(5)).toHaveText("Copy 20");
  await page.getByRole("link", { name: "More builds" }).click();
  await expect(cards).toHaveText(["Copy 1", `${word} storm`]);

  await page.goto("/players/nobody-has-this-name");
  await expect(page.getByRole("heading", { name: "Player not found" })).toBeVisible();
});

test("the author name is chosen and changed on the profile page", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/profile");
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const first = uniqueName("Mesa");
  await signUp(page, newAccount(first), "/profile");
  await expect(page.getByText(first, { exact: true })).toBeVisible();

  // Names can change once a minute, so age the first one. "owner" skips rules in the emulator.
  const headers = OWNER;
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

test("builds are liked once per player and sorted by likes", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const word = `zq${randomUUID().slice(0, 8)}`;
  const author = uniqueName("Volt");
  const id = await shareNewBuild(page, author, `${word} first`);
  await page.goto(`/community/${id}`);
  await expect(page.getByRole("button", { name: "Edit build" })).toHaveCount(0);
  await expect(page.getByRole("article").getByText("0 likes")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Like/ })).toHaveCount(0);

  // A newer build without likes, so the two orders differ.
  const headers = OWNER;
  const { fields } = (await (await page.request.get(`${DOCS}/${id}`, { headers })).json()) as {
    fields: Record<string, object>;
  };
  const newer = await page.request.patch(`${DOCS}/${id}-2`, {
    headers,
    data: {
      fields: {
        ...fields,
        id: { stringValue: `${id}-2` },
        name: { stringValue: `${word} second` },
        updatedAt: { timestampValue: new Date(Date.now() + 60_000).toISOString() },
      },
    },
  });
  expect(newer.ok()).toBe(true);

  const fan = await (await browser.newContext()).newPage();
  await fan.goto(`/community/${id}`);
  await expect(fan.getByRole("link", { name: /^Sign in to like/ })).toBeVisible();
  const { email } = await signInToOldAccount(fan);
  await fan.goto(`/community/${id}`);
  const like = fan.getByRole("button", { name: /^Like/ });
  await like.click();
  await verifyEmail(fan, email);
  await expect(like).toHaveAccessibleName("Like. 1 like");
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await fan.reload();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await expect(like).toHaveAccessibleName("Like. 1 like");

  const cards = fan.getByRole("main").getByRole("heading", { level: 3 });
  await fan.goto(`/community?q=${word}`);
  await expect(cards).toHaveText([`${word} second`, `${word} first`]);
  await fan.getByLabel("Sort by").selectOption("Most liked");
  await expect(fan).toHaveURL(/sort=popular/);
  await expect(cards).toHaveText([`${word} first`, `${word} second`]);

  await fan.goto(`/community/${id}`);
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await like.click();
  await expect(like).toHaveAccessibleName("Like. 0 likes");
  await fan.reload();
  await expect(like).toHaveAccessibleName("Like. 0 likes");
  await expect(like).toHaveAttribute("aria-pressed", "false");
});

test("a moderator picks, handles reports, removes and blocks", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const author = uniqueName("Loki");
  const word = `zq${randomUUID().slice(0, 8)}`;
  const id = await shareNewBuild(page, author, `${word} trick`);

  const mod = await (await browser.newContext()).newPage();
  mod.on("dialog", (d) => d.accept());
  const account = await signUp(mod);
  await mod.goto("/moderation");
  await expect(mod.getByText(/^This page is for moderators/)).toBeVisible();

  // Moderators are added by hand, as in docs/MODERATION.md.
  const uid = await uidOf(mod, account.email);
  const add = (path: string, fields: object) => seed(mod, path, fields);
  await add(`moderators/${uid}`, {});
  const report = {
    buildId: { stringValue: id },
    reporterId: { stringValue: "someone" },
    reason: { stringValue: "spam" },
    details: { stringValue: `Advert ${word}` },
    status: { stringValue: "open" },
    createdAt: { timestampValue: new Date().toISOString() },
  };
  await add(`reports/${id}_someone`, report);

  // Pick it.
  await mod.goto(`/community/${id}`);
  await mod.getByRole("button", { name: "Pick build" }).click();
  await expect(mod.getByRole("button", { name: "Remove pick" })).toBeVisible();
  await mod.goto(`/community?q=${word}&picked=1`);
  await expect(mod.getByRole("link", { name: `${word} trick` })).toBeVisible();

  // Dismiss a report, then act on a new one.
  await mod.goto("/profile");
  await mod.getByRole("link", { name: "Moderation" }).click();
  const item = mod.getByRole("listitem").filter({ hasText: `${word} trick` });
  await expect(item.getByText(`Advert ${word}`)).toBeVisible();
  await item.getByRole("button", { name: "Nothing wrong" }).click();
  await expect(item).toHaveCount(0);
  await add(`reports/${id}_other`, { ...report, reporterId: { stringValue: "other" } });
  await mod.reload();
  await item.getByRole("button", { name: "Remove build" }).click();
  await expect(item.getByRole("button", { name: `Allow ${word} trick again` })).toBeVisible();
  await expect(mod.getByText(`Advert ${word}`)).toHaveCount(0);
  await page.goto(`/community/${id}`);
  await expect(page.getByRole("heading", { name: "This build isn't shared" })).toBeVisible();

  // Allowed again, the author can share it; then the name and the player go.
  await item.getByRole("button", { name: `Allow ${word} trick again` }).click();
  await expect(item).toHaveCount(0);
  await page.goto(`/builder/saryn-prime?build=${id}`);
  await page.getByRole("button", { name: "Share" }).click();
  await expect(async () => {
    await dialog(page).getByRole("button", { name: "Publish" }).click();
    await expect(dialog(page).getByText("Your build is shared.")).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
  await mod.goto(`/community/${id}`);
  await mod.getByRole("button", { name: "Remove name" }).click();
  await expect(mod.getByText("an unknown player")).toBeVisible();
  await mod.getByRole("button", { name: "Block player" }).click();
  await expect(mod.getByRole("heading", { name: "This build isn't shared" })).toBeVisible();

  // Visitors never see the tools.
  const other = await shareNewBuild(
    await (await browser.newContext()).newPage(),
    uniqueName("Nyx"),
  );
  await page.goto(`/community/${other}`);
  await expect(page.getByRole("button", { name: "Report" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Moderator tools" })).toHaveCount(0);
});

test("players comment, answer, report and delete", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const author = uniqueName("Mag");
  const id = await shareNewBuild(page, author);
  const thread = (p: Page, text: string) =>
    p.getByRole("region", { name: "Comments" }).getByRole("listitem").filter({ hasText: text });

  // Someone without a verified email or a name gets both on the way.
  const fan = await (await browser.newContext()).newPage();
  fan.on("dialog", (d) => d.accept());
  await fan.goto(`/community/${id}`);
  await expect(fan.getByText("No comments yet.")).toBeVisible();
  await expect(fan.getByRole("link", { name: "Sign in to comment" })).toBeVisible();
  const { email } = await signInToOldAccount(fan);
  await fan.goto(`/community/${id}`);
  await fan.getByLabel("Add a comment").fill("Does this work\nwithout Forma?");
  await fan.getByRole("button", { name: "Post comment" }).click();
  await verifyEmail(fan, email);
  const fanName = uniqueName("Fan");
  await dialog(fan).getByLabel("Public name").fill(fanName);
  await dialog(fan).getByRole("button", { name: "Use this name" }).click();
  await expect(thread(fan, "without Forma?")).toContainText(fanName);
  await expect(fan.getByLabel("Add a comment")).toHaveValue("");

  // One right after the other is refused, and the text stays.
  await fan.getByLabel("Add a comment").fill("Hello?");
  await fan.getByRole("button", { name: "Post comment" }).click();
  await expect(fan.getByText(/^The comment couldn't be posted/)).toBeVisible();
  await expect(fan.getByLabel("Add a comment")).toHaveValue("Hello?");

  await page.goto(`/community/${id}`);
  await thread(page, "without Forma?").getByRole("button", { name: "Reply" }).click();
  await page.getByLabel(`Reply to ${fanName}`).fill("Yes, barely.");
  await page.getByRole("button", { name: "Post reply" }).click();
  await expect(page.getByLabel(`Reply to ${fanName}`)).toHaveCount(0);
  await fan.reload();
  const answer = thread(fan, "without Forma?").getByRole("listitem");
  await expect(answer).toContainText("Yes, barely.");
  await expect(answer.getByText("Author", { exact: true })).toBeVisible();
  await expect(answer.getByRole("button", { name: "Delete" })).toHaveCount(0);

  await answer.getByRole("button", { name: "Report comment" }).click();
  await expect(dialog(fan).getByLabel("Misleading description")).toHaveCount(0);
  await dialog(fan).getByLabel("Offensive or harassing text").check();
  await dialog(fan).getByRole("button", { name: "Send report" }).click();
  await expect(dialog(fan).getByText("Thanks, your report is in.")).toBeVisible();
  await dialog(fan).getByRole("button", { name: "Close" }).click();

  // Deleting the first comment leaves the answer.
  await thread(fan, "without Forma?").getByRole("button", { name: "Delete" }).first().click();
  await expect(thread(fan, "This comment was deleted.")).toContainText("Yes, barely.");

  // A moderator deals with the report, then blocks the fan, which removes their comments.
  const mod = await (await browser.newContext()).newPage();
  mod.on("dialog", (d) => d.accept());
  const account = await signUp(mod);
  await seed(mod, `moderators/${await uidOf(mod, account.email)}`, {});
  await mod.goto("/moderation");
  const item = mod.getByRole("listitem").filter({ hasText: author });
  await expect(item.getByRole("heading")).toHaveText("Comment on Spore storm");
  await expect(item.getByText("Yes, barely.")).toBeVisible();
  await item.getByRole("button", { name: "Delete comment" }).click();
  await expect(item).toHaveCount(0);

  const uid = await uidOf(fan, email);
  for (let i = 1; i <= 21; i++) {
    const at = { timestampValue: new Date(Date.now() - i * 60_000).toISOString() };
    await seed(mod, `published/${id}/comments/seed-${i}`, {
      authorId: { stringValue: uid },
      text: { stringValue: `Comment ${i}.` },
      threadAt: at,
      createdAt: at,
    });
  }
  await mod.goto(`/community/${id}`);
  await expect(thread(mod, "Comment 20.")).toBeVisible();
  await expect(thread(mod, "Comment 21.")).toHaveCount(0);
  await mod.getByRole("button", { name: "Show more comments" }).click();
  await expect(thread(mod, "Comment 21.")).toBeVisible();
  await expect(mod.getByRole("button", { name: "Show more comments" })).toHaveCount(0);
  await thread(mod, "Comment 5.").getByText("Moderate").click();
  await thread(mod, "Comment 5.").getByRole("button", { name: "Block player" }).click();
  await expect(mod.getByText("No comments yet.")).toBeVisible();
  await expect(mod.getByRole("heading", { level: 1 })).toHaveText("Spore storm");
});
