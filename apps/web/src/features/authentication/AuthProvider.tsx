"use client";

import { onAuthStateChanged, type User } from "firebase/auth";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getFirebase } from "@/lib/firebase/client";

interface AuthState {
  /** Null when signed out. */
  user: User | null;
  /** False until Firebase has restored (or ruled out) a session. */
  ready: boolean;
}

const AuthContext = createContext<AuthState>({ user: null, ready: false });

/**
 * After following the link in a verification email, the account is verified but the
 * stored sign-in token still says it isn't, for up to an hour. The database rules
 * look at the token, so they would refuse to share, like or report.
 */
async function renewOldToken(user: User): Promise<void> {
  try {
    const { claims } = await user.getIdTokenResult();
    if (claims.email_verified !== true) await user.getIdToken(true);
  } catch {
    // Offline, for example. Firebase renews the token by itself later.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, ready: false });

  useEffect(() => {
    const { auth } = getFirebase();
    return onAuthStateChanged(auth, async (user) => {
      if (user?.emailVerified) await renewOldToken(user);
      // Someone may have signed in or out meanwhile.
      if (auth.currentUser === user) setState({ user, ready: true });
    });
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
