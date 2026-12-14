import { expect, test, type Page } from "@playwright/test";
import {
  AUTH,
  emailedCode,
  enterCode,
  fillSignInForm,
  FIRESTORE,
  newAccount,
  OWNER,
  signInToOldAccount,
  signUp,
  submitSignUp,
  uniqueName,
} from "./helpers";

const alert = (page: Page) => page.getByRole("main").getByRole("alert");

async function uidOf(page: Page, email: string): Promise<string> {
  const res = await page.request.post(`${AUTH}/projects/demo-cephalon-forge/accounts:lookup`, {
    headers: OWNER,
    data: { email: [email] },
  });
  return ((await res.json()) as { users: { localId: string }[] }).users[0]!.localId;
}

/** Changes the stored code, to skip waiting. */
async function setCodeField(page: Page, email: string, field: string, value: number) {
  const path = `${FIRESTORE}/emailCodes/${await uidOf(page, email)}`;
  const res = await page.request.patch(
    `${path}?updateMask.fieldPaths=${field}&currentDocument.exists=true`,
    { headers: OWNER, data: { fields: { [field]: { integerValue: String(value) } } } },
  );
  expect(res.ok()).toBe(true);
}

const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

test("signing up takes a name, the password twice and the emailed code", async ({ page }) => {
  const account = newAccount();
  await submitSignUp(page, { ...account, name: "no spaces" });
  await expect(alert(page)).toContainText("Use letters, numbers");
  await submitSignUp(page, account, "something else");
  await expect(alert(page)).toHaveText("The two passwords don't match.");
  await submitSignUp(page, account);

  await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();
  await expect(page.getByText(account.email)).toBeVisible();
  const code = await emailedCode(page, account.email);
  expect(code).toMatch(/^\d{6}$/);
  await enterCode(page, wrong(code));
  await expect(alert(page)).toHaveText("That code isn't right. Check the latest email.");
  await enterCode(page, code);
  await expect(page).toHaveURL("/builds");

  // The name from the form is the public one.
  await page.goto("/profile");
  await expect(page.getByText(account.name, { exact: true })).toBeVisible();

  const second = newAccount(account.name.toUpperCase());
  await page.goto("/builds");
  await page.getByRole("button", { name: "Sign out" }).click();
  await submitSignUp(page, second);
  await expect(alert(page)).toHaveText("That name is taken.");
  await submitSignUp(page, { ...account, name: uniqueName("Tenno") });
  await expect(alert(page)).toContainText("An account with this email already exists.");
});

test("codes expire, run out of tries and can be sent again", async ({ page }) => {
  const account = newAccount();
  await submitSignUp(page, account);
  await expect(page.getByLabel("Verification code")).toBeVisible();
  const first = await emailedCode(page, account.email);

  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText(/^We just sent you a code/)).toBeVisible();

  await setCodeField(page, account.email, "expiresAt", Date.now() - 1000);
  await enterCode(page, first);
  await expect(alert(page)).toHaveText("This code has expired. Send a new one.");

  await setCodeField(page, account.email, "sentAt", Date.now() - 61_000);
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText(/^Sent a new code/)).toBeVisible();
  const next = await emailedCode(page, account.email);

  // After five wrong tries even the right code is refused.
  for (let i = 0; i < 5; i++) {
    await enterCode(page, wrong(next));
    await expect(alert(page)).toHaveText("That code isn't right. Check the latest email.");
  }
  await enterCode(page, next);
  await expect(alert(page)).toHaveText("Too many wrong codes. Send a new one.");

  await setCodeField(page, account.email, "sentAt", Date.now() - 61_000);
  await setCodeField(page, account.email, "sentToday", 5);
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(alert(page)).toContainText("all the codes for today");
});

test("leaving before entering the code: signing in asks for it again", async ({ page }) => {
  const account = newAccount();
  await submitSignUp(page, account);
  await expect(page.getByLabel("Verification code")).toBeVisible();
  await page.getByRole("button", { name: "Use a different account" }).click();
  await expect(page.getByRole("heading", { name: /Sign in|Create your account/ })).toBeVisible();

  // Someone else takes the name meanwhile.
  const other = await (await page.context().browser()!.newContext()).newPage();
  await signUp(other, newAccount(account.name));

  await page.goto("/sign-in?next=/profile");
  await expect(async () => {
    await fillSignInForm(page, account);
    await page.getByRole("button", { name: "Sign in", exact: true }).click({ timeout: 500 });
    await expect(page.getByRole("button", { name: "Send code" })).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await page.getByRole("button", { name: "Send code" }).click();
  await enterCode(page, await emailedCode(page, account.email));
  await expect(page.getByRole("heading", { name: "Choose another name" })).toBeVisible();
  const name = uniqueName("Tenno");
  await page.getByLabel("Public name").fill(name);
  await page.getByRole("button", { name: "Use this name" }).click();
  await expect(page).toHaveURL("/profile");
  await expect(page.getByText(name, { exact: true })).toBeVisible();
});

test("the code routes refuse visitors, and an address changed after sending", async ({ page }) => {
  for (const action of ["send", "check"]) {
    const res = await page.request.post(`/api/email-code/${action}`, { data: { code: "123456" } });
    expect(res.status()).toBe(401);
  }

  const { email, password } = await signInToOldAccount(page);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("Verification code")).toBeVisible();
  const code = await emailedCode(page, email);
  const key = "key=demo-api-key";
  const post = async (path: string, data: object) =>
    (await (await page.request.post(`${AUTH}/${path}?${key}`, { data })).json()) as {
      idToken: string;
    };
  const signIn = (address: string) =>
    post("accounts:signInWithPassword", { email: address, password, returnSecureToken: true });
  const victim = `victim-${email}`;
  const { idToken } = await signIn(email);
  await post("accounts:update", { idToken, email: victim, returnSecureToken: true });
  const res = await page.request.post("/api/email-code/check", {
    headers: { Authorization: `Bearer ${(await signIn(victim)).idToken}` },
    data: { code },
  });
  expect(res.status()).toBe(400);
});
