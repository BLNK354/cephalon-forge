/** Friendly messages for Firebase Auth error codes. Unknown codes get a generic message. */
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/invalid-email": "That email address isn't valid.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
  "auth/missing-email": "Enter your email address.",
  "auth/missing-password": "Enter a password.",
  "auth/weak-password": "Use a password with at least 6 characters.",
  "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
  "auth/popup-closed-by-user": "The sign-in window was closed before finishing.",
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups and try again.",
  "auth/network-request-failed": "Couldn't reach the sign-in service. Check your connection.",
};

export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  return (code && MESSAGES[code]) || "Sign-in failed. Please try again.";
}
