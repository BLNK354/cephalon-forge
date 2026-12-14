import type { User } from "firebase/auth";
import { CommunityError, getDisplayName, setDisplayName } from "./community";

/* The browser's side of the 6-digit codes: verifying an address, choosing a new password. */

async function post(path: string, body: object, user?: User) {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(user && { Authorization: `Bearer ${await user.getIdToken()}` }),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CommunityError("Couldn't reach the site. Check your connection and try again.");
  }
  const reply = (await res.json().catch(() => ({}))) as {
    error?: string;
    verified?: boolean;
    wait?: number;
  };
  if (!res.ok) throw new CommunityError(reply.error ?? "Something went wrong. Please try again.");
  return reply;
}

/**
 * Emails a code. `wait` is set when one was sent moments ago and still counts;
 * `verified` when there's nothing left to do.
 */
export function sendEmailCode(user: User): Promise<{ verified?: boolean; wait?: number }> {
  return post("email-code/send", {}, user);
}

export async function checkEmailCode(user: User, code: string): Promise<void> {
  await post("email-code/check", { code }, user);
}

/**
 * After verifying: renews the sign-in token, because the database rules look at it, and
 * claims the name typed at sign-up. Returns the player's name, or null if they have none
 * (someone may have taken it meanwhile; they choose another).
 */
export async function finishVerifying(user: User): Promise<string | null> {
  await user.reload();
  await user.getIdToken(true);
  const current = await getDisplayName(user.uid);
  if (current || !user.displayName) return current;
  try {
    return await setDisplayName(user.uid, user.displayName);
  } catch (err) {
    if (err instanceof CommunityError) return null;
    throw err;
  }
}

/** Emails a code if the address has an account. Doesn't tell whether it does. */
export async function sendResetCode(email: string): Promise<void> {
  await post("password-reset/send", { email });
}

export async function resetPassword(email: string, code: string, password: string): Promise<void> {
  await post("password-reset/check", { email, code, password });
}
