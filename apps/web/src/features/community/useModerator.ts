import { useEffect, useState } from "react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { isModerator } from "@/services/moderation";

/** The signed-in player's id if they're a verified moderator. Undefined while checking. */
export function useModerator(): string | null | undefined {
  const { user, ready } = useAuth();
  const uid = user?.emailVerified ? user.uid : null;
  const [checked, setChecked] = useState<{ uid: string; yes: boolean } | null>(null);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    isModerator(uid)
      .catch(() => false)
      .then((yes) => !cancelled && setChecked({ uid, yes }));
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (!ready) return undefined;
  if (!uid) return null;
  if (checked?.uid !== uid) return undefined;
  return checked.yes ? uid : null;
}
