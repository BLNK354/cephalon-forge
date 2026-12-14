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

test("a forgotten password is replaced with an emailed code", async ({ page }) => {
  const account = await signUp(page);
  const elsewhere = await (await page.context().browser()!.newContext()).newPage();
  const tokenFor = async (password: string) => {
    const res = await page.request.post(`${AUTH}/accounts:signInWithPassword?key=demo-api-key`, {
      data: { email: account.email, password, returnSecureToken: true },
    });
    return res.ok();
  };

  await elsewhere.goto("/sign-in");
  await expect(async () => {
    await elsewhere.getByRole("button", { name: "Forgot password?" }).click({ timeout: 500 });
    await expect(elsewhere.getByRole("button", { name: "Send code" })).toBeVisible({
      timeout: 500,
    });
  }).toPass();
  await elsewhere.getByLabel("Email").fill("not an address");
  await elsewhere.getByRole("button", { name: "Send code" }).click();
  await expect(alert(elsewhere)).toHaveText("That email address isn't valid.");
  const signUpCode = await emailedCode(page, account.email);
  await elsewhere.getByLabel("Email").fill(account.email);
  await elsewhere.getByRole("button", { name: "Send code" }).click();
  // The email goes out after the page has its answer.
  await expect(elsewhere.getByLabel("Code from the email")).toBeVisible();
  await expect.poll(() => emailedCode(page, account.email)).not.toBe(signUpCode);
  const code = await emailedCode(page, account.email);

  const password = `new-${account.password}`;
  const submit = async (digits: string, first = password, repeat = first) => {
    await elsewhere.getByLabel("Code from the email").fill(digits);
    await elsewhere.getByLabel("New password", { exact: true }).fill(first);
    await elsewhere.getByLabel("Repeat new password").fill(repeat);
    await elsewhere.getByRole("button", { name: "Save password" }).click();
  };
  await submit(code, password, "different");
  await expect(alert(elsewhere)).toHaveText("The two passwords don't match.");
  await submit(code, "short");
  await expect(alert(elsewhere)).toHaveText("Use a password with at least 6 characters.");
  await submit(wrong(code));
  await expect(alert(elsewhere)).toContainText("That code isn't right or no longer works.");
  expect(await tokenFor(account.password)).toBe(true);

  await submit(code);
  await expect(elsewhere).toHaveURL("/builds");
  expect(await tokenFor(account.password)).toBe(false);
  expect(await tokenFor(password)).toBe(true);

  // A code works once.
  const again = await page.request.post("/api/password-reset/check", {
    data: { email: account.email, code, password: "another one" },
  });
  expect(again.status()).toBe(400);
});

test("password resets don't tell who has an account, and stop guessing", async ({ page }) => {
  const account = newAccount();
  await submitSignUp(page, account);
  await expect(page.getByLabel("Verification code")).toBeVisible();
  const verifying = await emailedCode(page, account.email);
  const send = async (email: string) => {
    const res = await page.request.post("/api/password-reset/send", { data: { email } });
    return [res.status(), await res.json()];
  };
  const check = async (email: string, code: string) => {
    const data = { email, code, password: "a new password" };
    const res = await page.request.post("/api/password-reset/check", { data });
    return [res.status(), await res.json()];
  };
  const stranger = newAccount().email;

  expect(await send(account.email)).toEqual(await send(stranger));
  await expect.poll(() => emailedCode(page, account.email)).not.toBe(verifying);
  const code = await emailedCode(page, account.email);
  const refusal = await check(stranger, code);
  expect(refusal[0]).toBe(400);
  // The sign-up code doesn't reset the password.
  expect(await check(account.email, verifying)).toEqual(refusal);
  for (let i = 0; i < 4; i++) expect(await check(account.email, wrong(code))).toEqual(refusal);
  expect(await check(account.email, code)).toEqual(refusal);
});
