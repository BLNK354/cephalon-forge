"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LOADOUT_NAME_MAX, LOADOUT_SLOTS, type Loadout } from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { dangerButton, fieldClass, primaryButton } from "@/features/community/styles";
import { buildErrorMessage } from "@/services/builds";
import { createLoadout, deleteLoadout, listMyLoadouts } from "@/services/loadouts";

type State =
  { kind: "loading" } | { kind: "ready"; loadouts: Loadout[] } | { kind: "error"; message: string };

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Keyed by account, so one account's list is never shown to the next. */
export function MyLoadouts() {
  const { user } = useAuth();
  return <AccountLoadouts key={user?.uid ?? "signed-out"} />;
}

function AccountLoadouts() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    listMyLoadouts(user.uid)
      .then((loadouts) => !cancelled && setState({ kind: "ready", loadouts }))
      .catch(
        () =>
          !cancelled && setState({ kind: "error", message: "Your loadouts couldn't be loaded." }),
      );
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  if (!ready) return <p className="text-slate-400">Loading…</p>;
  if (!user) {
    return (
      <p className="text-slate-300">
        <Link href="/sign-in?next=/loadouts" className="text-cyan-300 hover:underline">
          Sign in
        </Link>{" "}
        to make loadouts from your saved builds.
      </p>
    );
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy("create");
    setError(null);
    try {
      const id = await createLoadout(user.uid, { name, builds: {} });
      router.push(`/loadouts/${id}`);
    } catch (err) {
      setError(buildErrorMessage(err));
      setBusy(null);
    }
  }

  async function remove(loadout: Loadout) {
    if (!window.confirm(`Delete "${loadout.name}"? Its builds stay. This can't be undone.`)) return;
    setBusy(loadout.id);
    try {
      await deleteLoadout(loadout.id);
      setState((s) =>
        s.kind === "ready" ? { ...s, loadouts: s.loadouts.filter((l) => l.id !== loadout.id) } : s,
      );
    } catch (err) {
      window.alert(buildErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <form onSubmit={create} className="hud flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-0 flex-1 basis-60 text-sm text-slate-300">
          New loadout name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LOADOUT_NAME_MAX}
            placeholder="Steel Path survival"
            className={fieldClass}
          />
        </label>
        <button type="submit" disabled={busy !== null || !name.trim()} className={primaryButton}>
          {busy === "create" ? "Creating…" : "Create loadout"}
        </button>
        {error && (
          <p role="alert" className="basis-full text-sm text-rose-300">
            {error}
          </p>
        )}
      </form>
      {state.kind === "loading" && (
        <p className="mt-6 text-slate-400" role="status">
          Loading your loadouts…
        </p>
      )}
      {state.kind === "error" && (
        <p className="mt-6 text-rose-300" role="alert">
          {state.message}
        </p>
      )}
      {state.kind === "ready" && state.loadouts.length === 0 && (
        <p className="mt-6 text-slate-300">No loadouts yet. Name one above to start.</p>
      )}
      <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link href="/loadouts/make" className="text-cyan-300 hover:underline">
          Make a loadout for a goal
        </Link>
        {state.kind === "ready" && state.loadouts.length > 1 && (
          <Link href="/loadouts/compare" className="text-cyan-300 hover:underline">
            Compare two loadouts
          </Link>
        )}
      </p>
      {state.kind === "ready" && state.loadouts.length > 0 && (
        <ul className="mt-6 space-y-3">
          {state.loadouts.map((l) => {
            const filled = LOADOUT_SLOTS.filter((s) => l.builds[s]).length;
            return (
              <li key={l.id} className="hud flex flex-wrap items-center justify-between gap-3 p-3">
                <Link
                  href={`/loadouts/${l.id}`}
                  className="min-w-0 flex-1 basis-44 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
                >
                  <span className="block truncate font-medium text-slate-100 hover:text-cyan-200">
                    {l.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-400">
                    {filled} of {LOADOUT_SLOTS.length} pieces · updated{" "}
                    {dateFormat.format(l.updatedAt)}
                  </span>
                </Link>
                <button
                  type="button"
                  disabled={busy === l.id}
                  onClick={() => remove(l)}
                  aria-label={`Delete ${l.name}`}
                  className={dangerButton}
                >
                  {busy === l.id ? "Deleting…" : "Delete"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
