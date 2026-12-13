import type { User } from "firebase/auth";
import { useEffect, useState } from "react";
import { communityErrorMessage, getDisplayName } from "@/services/community";

/** The player's public name: undefined while loading, null when they haven't chosen one. */
export function useDisplayName(user: User) {
  const [name, setName] = useState<string | null>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDisplayName(user.uid)
      .then((n) => {
        if (cancelled) return;
        setName(n);
        setError(null);
      })
      .catch((err) => !cancelled && setError(communityErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [user]);

  return { name, setName, error };
}
