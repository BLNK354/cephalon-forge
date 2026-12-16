import { expect, test, type Page } from "@playwright/test";
import { equipMod, openBuilder, signUp } from "./helpers";

// The server answers with a stand-in here (AI_FAKE) that quotes the facts, not the real AI.

const box = (page: Page) => page.getByRole("region", { name: "Ask about this build" });

test("asks signed-out players to sign in", async ({ page }) => {
  await openBuilder(page, "saryn-prime");
  await expect(box(page)).toContainText("to ask questions about your build.");
});

test("answers a question from the build's own numbers", async ({ page }) => {
  await signUp(page);
  await openBuilder(page, "saryn-prime");
  await equipMod(page, "Mod 1", "Intensify");

  await box(page).getByRole("button", { name: "Which mod adds the most strength?" }).click();
  await box(page).getByRole("button", { name: "Ask", exact: true }).click();

  await expect(box(page)).toContainText("Answered by AI");
  await expect(box(page)).toContainText(/From the facts: Ability Strength: 1\d\d%\./);
  await expect(box(page)).toContainText("9 questions left today.");

  await equipMod(page, "Mod 2", "Streamline");
  await expect(box(page)).toContainText("Your build has changed since you asked");
});
