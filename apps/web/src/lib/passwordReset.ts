import { getAuth, type UserRecord } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { after } from "next/server";
import { codesReady, deliverCode, isCode, makeCode, spendCode } from "./emailCode";
import { getAdminApp } from "./firebase/admin";

/*
 * Choosing a new password with a 6-digit code from an email. Anyone can call this for
 * any address, so the answers never tell whether it has an account, and there are
 * fewer codes a day than for verifying: a guessed one would take over the account.
 * Codes are in `resetCodes/{uid}`, apart from the verifying ones, so neither works
 * in place of the other.
 */

const MAX_PER_DAY = 3;

const answer = (status: number, error?: string) =>
  Response.json(error ? { error } : {}, { status });

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

async function findAccount(email: string) {
  const app = getAdminApp()!;
  let user: UserRecord;
  try {
    user = await getAuth(app).getUserByEmail(email);
  } catch (err) {
    const { code } = err as { code?: string };
    if (code === "auth/user-not-found" || code === "auth/invalid-email") return null;
    throw err;
  }
  if (user.disabled || !user.email) return null;
  const ref = getFirestore(app).collection("resetCodes").doc(user.uid);
  return { uid: user.uid, email: user.email, ref };
}

export async function sendResetCode(request: Request): Promise<Response> {
  if (!getAdminApp() || !codesReady()) return answer(503, "Password resets aren't set up yet.");
  const { email } = await readBody(request);
  if (typeof email !== "string" || email.length > 320 || !/^\S+@\S+$/.test(email)) {
    return answer(400, "That email address isn't valid.");
  }
  // After answering, so that not even the time it takes tells whether there's an account.
  after(async () => {
    try {
      const account = await findAccount(email);
      if (!account) return;
      const made = await makeCode(account.ref, account.email, MAX_PER_DAY);
      if ("code" in made) {
        await deliverCode(account.ref, account.email, made.code, "password reset");
      }
    } catch (err) {
      console.error("password reset email failed", err);
    }
  });
  return answer(200);
}

export async function resetPassword(request: Request): Promise<Response> {
  if (!getAdminApp()) return answer(503, "Password resets aren't set up yet.");
  const { email, code, password } = await readBody(request);
  if (typeof email !== "string" || !isCode(code)) {
    return answer(400, "Enter the 6 digits from the email.");
  }
  // Before the code is used up. Firebase has the same limits.
  if (typeof password !== "string" || password.length < 6 || password.length > 4096) {
    return answer(400, "Use a password with at least 6 characters.");
  }
  try {
    const account = await findAccount(email);
    if (!account || (await spendCode(account.ref, account.email, code)) !== "right") {
      return answer(
        400,
        "That code isn't right or no longer works. Check the latest email, or send a new code.",
      );
    }
    const auth = getAuth(getAdminApp()!);
    await auth.updateUser(account.uid, { password });
    // Whoever knew the old password is signed out.
    await auth.revokeRefreshTokens(account.uid);
    return answer(200);
  } catch (err) {
    console.error("password reset failed", err);
    return answer(500, "Something went wrong. Please try again.");
  }
}
