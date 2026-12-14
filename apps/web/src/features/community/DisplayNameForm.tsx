"use client";

import { useState, type FormEvent } from "react";
import { communityErrorMessage, setDisplayName } from "@/services/community";
import { fieldClass, plainButton, primaryButton } from "./styles";
import { ErrorText } from "./ui";

export function DisplayNameForm(props: {
  uid: string;
  current: string | null;
  onSaved: (name: string) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(props.current ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      props.onSaved(await setDisplayName(props.uid, name));
    } catch (err) {
      setError(communityErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <div>
        <label htmlFor="display-name" className="font-medium text-slate-300">
          Public name
        </label>
        <input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          autoComplete="off"
          aria-describedby="display-name-hint"
          className={fieldClass}
        />
        <p id="display-name-hint" className="mt-1 text-xs text-slate-400">
          Shown on builds you share and comments you write. 3 to 24 letters, numbers, dots, dashes
          or underscores.
        </p>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? "Checking…" : "Use this name"}
        </button>
        {props.onCancel && (
          <button type="button" disabled={busy} onClick={props.onCancel} className={plainButton}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
