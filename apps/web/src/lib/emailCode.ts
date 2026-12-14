import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { getFirestore, type DocumentReference } from "firebase-admin/firestore";
import { getAdminApp } from "./firebase/admin";
import { useEmulators } from "./firebase/config";
import { mailReady, sendCodeEmail, type CodeKind } from "./mail";

/*
 * Verifying an email address with a 6-digit code. `emailCodes/{uid}` holds one code
 * per account, hashed; firestore.rules lets nobody read or write it from a browser.
 * The limits matter: six digits can be guessed, given enough tries.
 * Password resets (passwordReset.ts) use the same codes, kept in `resetCodes`.
 */

const VALID_MINUTES = 30;
const WAIT_SECONDS = 60;
const MAX_TRIES = 5;
const MAX_PER_DAY = 5;

interface StoredCode {
  /** The address the code went to. A code never verifies another one. */
  email: string;
  salt: string;
  /** Empty when there's no code to check. */
  hash: string;
  expiresAt: number;
  sentAt: number;
  tries: number;
  day: string;
  sentToday: number;
}

export type CodeReply =
  | { status: 200; body: { verified?: true; wait?: number } }
  | { status: 400 | 401 | 429 | 500 | 502 | 503; body: { error: string } };

const refuse = (
  status: Exclude<CodeReply["status"], 200>,
  error: string,
): Extract<CodeReply, { body: { error: string } }> => ({ status, body: { error } });

const hashCode = (salt: string, code: string) =>
  createHash("sha256").update(`${salt}:${code}`).digest("hex");

const sameHash = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const isCode = (input: unknown): input is string =>
  typeof input === "string" && /^\d{6}$/.test(input);

export const codesReady = () => useEmulators || mailReady();

/** Answers for the signed-in account, or with why it can't. */
async function forAccount(
  request: Request,
  action: (user: UserRecord & { email: string }, ref: DocumentReference) => Promise<CodeReply>,
): Promise<Response> {
  const reply = await (async (): Promise<CodeReply> => {
    const app = getAdminApp();
    if (!app) return refuse(503, "Verification emails aren't set up yet.");
    const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    let user: UserRecord;
    try {
      const { uid } = await getAuth(app).verifyIdToken(token ?? "");
      // The account as it is now: the token can hold an older address.
      user = await getAuth(app).getUser(uid);
    } catch {
      return refuse(401, "Sign in again to continue.");
    }
    if (user.disabled || !user.email) return refuse(401, "This account can't be verified.");
    if (user.emailVerified) return { status: 200, body: { verified: true } };
    const ref = getFirestore(app).collection("emailCodes").doc(user.uid);
    return action(user as UserRecord & { email: string }, ref);
  })().catch((err: unknown) => {
    console.error("email code failed", err);
    return refuse(500, "Something went wrong. Please try again.");
  });
  return Response.json(reply.body, { status: reply.status });
}

/** Stores a new code, unless one was just sent (`wait`, in seconds) or today's are used up. */
export async function makeCode(
  ref: DocumentReference,
  email: string,
  perDay: number,
): Promise<{ code: string } | { wait: number } | { usedUp: true }> {
  const code = randomInt(1_000_000).toString().padStart(6, "0");
  return ref.firestore.runTransaction(async (t) => {
    const old = (await t.get(ref)).data() as StoredCode | undefined;
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const sentToday = old?.day === day ? old.sentToday : 0;
    const wait = old ? Math.ceil((old.sentAt + WAIT_SECONDS * 1000 - now) / 1000) : 0;
    if (old?.email === email && wait > 0) return { wait };
    if (sentToday >= perDay) return { usedUp: true as const };
    const salt = randomBytes(16).toString("hex");
    t.set(ref, {
      email,
      salt,
      hash: hashCode(salt, code),
      expiresAt: now + VALID_MINUTES * 60_000,
      sentAt: now,
      tries: 0,
      day,
      sentToday: sentToday + 1,
    } satisfies StoredCode);
    return { code };
  });
}

/** Emails a code from `makeCode`. If that fails, the player can ask for another right away. */
export async function deliverCode(
  ref: DocumentReference,
  email: string,
  code: string,
  kind: CodeKind,
): Promise<void> {
  if (useEmulators) {
    // No real email in development and tests: the code is in the log and the emulator.
    console.log(`The ${kind} code for ${email}: ${code}`);
    await ref.firestore.collection("testMail").doc(email).set({ code });
    return;
  }
  try {
    await sendCodeEmail(email, code, VALID_MINUTES, kind);
  } catch (err) {
    await ref.update({ hash: "", sentAt: 0 });
    throw err;
  }
}

/** Uses up the code if it's right; counts a wrong try if it isn't. */
export function spendCode(
  ref: DocumentReference,
  email: string,
  input: string,
): Promise<"right" | "wrong" | "expired" | "locked"> {
  return ref.firestore.runTransaction(async (t) => {
    const stored = (await t.get(ref)).data() as StoredCode | undefined;
    if (!stored?.hash || stored.email !== email || stored.expiresAt <= Date.now()) return "expired";
    if (stored.tries >= MAX_TRIES) return "locked";
    if (!sameHash(stored.hash, hashCode(stored.salt, input))) {
      t.update(ref, { tries: stored.tries + 1 });
      return "wrong";
    }
    t.update(ref, { hash: "" });
    return "right";
  });
}

export function sendCode(request: Request): Promise<Response> {
  return forAccount(request, async ({ email }, ref) => {
    if (!codesReady()) return refuse(503, "Verification emails aren't set up yet.");
    const made = await makeCode(ref, email, MAX_PER_DAY);
    if ("wait" in made) return { status: 200, body: { wait: made.wait } };
    if ("usedUp" in made) {
      return refuse(429, "That's all the codes for today. Try again tomorrow.");
    }
    try {
      await deliverCode(ref, email, made.code, "verification");
    } catch (err) {
      console.error("verification email failed", err);
      return refuse(502, "The email couldn't be sent. Check the address, or try again later.");
    }
    return { status: 200, body: {} };
  });
}

const CODE_ERRORS = {
  expired: "This code has expired. Send a new one.",
  locked: "Too many wrong codes. Send a new one.",
  wrong: "That code isn't right. Check the latest email.",
};

export function checkCode(request: Request): Promise<Response> {
  return forAccount(request, async ({ uid, email }, ref) => {
    const input = ((await request.json().catch(() => null)) as { code?: unknown } | null)?.code;
    if (!isCode(input)) return refuse(400, "Enter the 6 digits from the email.");
    const result = await spendCode(ref, email, input);
    if (result !== "right") return refuse(result === "locked" ? 429 : 400, CODE_ERRORS[result]);

    const auth = getAuth(getAdminApp()!);
    const updated = await auth.updateUser(uid, { emailVerified: true });
    if (updated.email !== email) {
      // The address changed while the code was being checked.
      await auth.updateUser(uid, { emailVerified: false });
      return refuse(400, CODE_ERRORS.expired);
    }
    await ref.delete();
    return { status: 200, body: { verified: true } };
  });
}
