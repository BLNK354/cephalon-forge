import { expect, test } from "@playwright/test";
import { closeWelcome } from "./helpers";

test("the home page shows the maker's note once a visit", async ({ page }) => {
  await page.goto("/");
  const note = page.getByRole("dialog", { name: "Welcome, Tenno" });
  await expect(note).toContainText("work in progress");
  await expect(note.getByRole("link", { name: /^Join my Discord/ })).toHaveAttribute(
    "href",
    /^https:\/\/discord\.gg\//,
  );
  await closeWelcome(page);

  // Back on the home page in the same visit: no note.
  await page.goto("/builder");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(note).toBeHidden();
});

test("the note's button goes to the builder", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("dialog", { name: "Welcome, Tenno" })
    .getByRole("link", { name: "Start building" })
    .click();
  await expect(page).toHaveURL("/builder");
});
