"use client";

import type { User } from "firebase/auth";
import { useEffect, useState } from "react";
import { getDisplayName } from "@/services/community";
import { DisplayNameForm } from "./DisplayNameForm";
import { Dialog } from "./ui";

/** The player's public name with a way to change it. Nothing until they've chosen one. */
export function PublicName({ user }: { user: User }) {
  const [name, setName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getDisplayName(user.uid)
      .then((n) => !cancelled && setName(n))
      .catch(() => {}); // Only a convenience here; sharing a build reports problems.
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!name) return null;
  return (
    <div className="text-sm text-slate-300">
      You share builds as <strong className="text-slate-50">{name}</strong>.{" "}
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="text-cyan-300 underline focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        Change name
      </button>
      {editing && (
        <Dialog title="Change public name" onClose={() => setEditing(false)}>
          <DisplayNameForm
            uid={user.uid}
            current={name}
            onCancel={() => setEditing(false)}
            onSaved={(n) => {
              setName(n);
              setEditing(false);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
