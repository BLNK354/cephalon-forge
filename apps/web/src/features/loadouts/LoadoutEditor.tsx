"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  buildItemId,
  buildKind,
  LOADOUT_NAME_MAX,
  LOADOUT_SLOT_LABELS,
  LOADOUT_SLOTS,
  type Loadout,
  type LoadoutBuilds,
  type LoadoutSlot,
  type SavedBuild,
} from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { useAuth } from "@/features/authentication/AuthProvider";
import { CopyLinkButton } from "@/features/community/CopyLinkButton";
import { dangerButton, fieldClass, plainButton, primaryButton } from "@/features/community/styles";
import { builderHref } from "@/features/saved-builds/builderHref";
import { buildErrorMessage, listAllMyBuilds } from "@/services/builds";
import { communityErrorMessage } from "@/services/community";
import {
  deleteLoadout,
  getMyLoadout,
  shareLoadout,
  sharedAt,
  unshareLoadout,
  updateLoadout,
} from "@/services/loadouts";
import { fitsSlot, itemName, type ItemNames } from "./fits";
import { LoadoutTogether } from "./LoadoutTogether";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; loadout: Loadout; builds: SavedBuild[]; sharedAt: number | null };

const ART = { warframe: "warframes", companion: "companions" } as const;

/** Keyed by account and loadout, so nothing carries over from one to the next. */
export function LoadoutEditor(props: { loadoutId: string; names: ItemNames }) {
  const { user } = useAuth();
  return <AccountLoadout key={`${user?.uid ?? "signed-out"}/${props.loadoutId}`} {...props} />;
}

function AccountLoadout({ loadoutId, names }: { loadoutId: string; names: ItemNames }) {
  const { user, ready } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    Promise.all([
      getMyLoadout(loadoutId),
      listAllMyBuilds(user.uid),
      // The sharing state is extra: the editor still works without it.
      sharedAt(loadoutId).catch(() => null),
    ])
      .then(([loadout, builds, shared]) => {
        if (cancelled) return;
        setState(
          loadout ? { kind: "ready", loadout, builds, sharedAt: shared } : { kind: "missing" },
        );
      })
      .catch(
        () =>
          !cancelled && setState({ kind: "error", message: "This loadout couldn't be loaded." }),
      );
    return () => {
      cancelled = true;
    };
  }, [ready, user, loadoutId]);

  if (!ready) return <p className="text-slate-400">Loading…</p>;
  if (!user) {
    return (
      <p className="text-slate-300">
        <Link
          href={`/sign-in?next=/loadouts/${loadoutId}`}
          className="text-cyan-300 hover:underline"
        >
          Sign in
        </Link>{" "}
        to see your loadouts.
      </p>
    );
  }
  if (state.kind === "loading") {
    return (
      <p className="text-slate-400" role="status">
        Loading your loadout…
      </p>
    );
  }
  if (state.kind === "missing") {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-50">Loadout not found</h1>
        <p className="mt-2 text-slate-300">
          It may have been deleted.{" "}
          <Link href="/loadouts" className="text-cyan-300 hover:underline">
            Back to your loadouts
          </Link>
        </p>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <p className="text-rose-300" role="alert">
        {state.message}
      </p>
    );
  }
  return (
    <Editor
      uid={user.uid}
      initial={state.loadout}
      builds={state.builds}
      initialSharedAt={state.sharedAt}
      names={names}
    />
  );
}

function Editor(props: {
  uid: string;
  initial: Loadout;
  builds: SavedBuild[];
  initialSharedAt: number | null;
  names: ItemNames;
}) {
  const { names } = props;
  const router = useRouter();
  const [saved, setSaved] = useState({ name: props.initial.name, builds: props.initial.builds });
  const [name, setName] = useState(saved.name);
  const [builds, setBuilds] = useState<LoadoutBuilds>(saved.builds);
  const [shared, setShared] = useState(props.initialSharedAt);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const byId = useMemo(() => new Map(props.builds.map((b) => [b.id, b])), [props.builds]);
  const companionWeapons = useMemo(() => new Set(names.companionWeaponIds), [names]);
  const dirty =
    name.trim() !== saved.name ||
    LOADOUT_SLOTS.some((slot) => (builds[slot] ?? null) !== (saved.builds[slot] ?? null));

  function choose(slot: LoadoutSlot, buildId: string) {
    setBuilds((b) => {
      const next = { ...b };
      if (buildId) next[slot] = buildId;
      else delete next[slot];
      return next;
    });
    setMessage(null);
  }

  async function run(what: string, work: () => Promise<string>, errorText = buildErrorMessage) {
    setBusy(what);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await work() });
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) });
    } finally {
      setBusy(null);
    }
  }

  const save = () =>
    run("save", async () => {
      const request = { name: name.trim(), builds };
      await updateLoadout(props.initial.id, request);
      setSaved(request);
      setName(request.name);
      return shared ? "Saved. The shared copy stays as it was until you update it." : "Saved.";
    });

  const share = () =>
    run(
      "share",
      async () => {
        await shareLoadout(props.uid, props.initial.id);
        setShared(Date.now());
        return shared ? "The shared copy now matches your builds." : "Shared. Copy the link below.";
      },
      communityErrorMessage,
    );

  const unshare = () =>
    run(
      "unshare",
      async () => {
        await unshareLoadout(props.initial.id);
        setShared(null);
        return "No longer shared. The link doesn't work any more.";
      },
      communityErrorMessage,
    );

  async function remove() {
    if (!window.confirm(`Delete "${saved.name}"? Its builds stay. This can't be undone.`)) return;
    setBusy("delete");
    try {
      await deleteLoadout(props.initial.id);
      router.push("/loadouts");
    } catch (err) {
      setMessage({ ok: false, text: buildErrorMessage(err) });
      setBusy(null);
    }
  }

  return (
    <div>
      <p className="text-sm">
        <Link href="/loadouts" className="text-cyan-300 hover:underline">
          ← My loadouts
        </Link>
      </p>
      <h1 className="mt-2 truncate text-3xl font-semibold tracking-tight text-slate-50">
        {saved.name}
      </h1>
      <p className="mt-2 max-w-prose text-sm text-slate-400">
        A loadout uses your saved builds. Change a build and every loadout with it changes too.
      </p>

      <label className="mt-6 block max-w-md text-sm text-slate-300">
        Name
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setMessage(null);
          }}
          maxLength={LOADOUT_NAME_MAX}
          className={fieldClass}
        />
      </label>

      <ul className="mt-6 space-y-3">
        {LOADOUT_SLOTS.map((slot) => {
          const chosenId = builds[slot];
          const chosen = chosenId ? byId.get(chosenId) : undefined;
          const options = props.builds.filter((b) => fitsSlot(b, slot, companionWeapons));
          const selectId = `slot-${slot}`;
          return (
            <li key={slot} className="hud flex flex-wrap items-center gap-3 p-3">
              <div className="h-14 w-14 shrink-0">
                {chosen && (
                  <GameArt
                    folder={
                      buildKind(chosen) === "warframe" || buildKind(chosen) === "companion"
                        ? ART[buildKind(chosen) as "warframe" | "companion"]
                        : "weapons"
                    }
                    id={buildItemId(chosen)}
                    className="h-14 w-14 object-contain object-bottom"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 basis-56">
                <label htmlFor={selectId} className="block text-xs text-slate-400">
                  {LOADOUT_SLOT_LABELS[slot]}
                </label>
                <select
                  id={selectId}
                  value={chosenId ?? ""}
                  onChange={(e) => choose(slot, e.target.value)}
                  className={fieldClass}
                >
                  <option value="">None</option>
                  {chosenId && !chosen && <option value={chosenId}>Missing build</option>}
                  {options.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({itemName(names, buildKind(b), buildItemId(b))})
                    </option>
                  ))}
                </select>
                {chosenId && !chosen && (
                  <p className="mt-1 text-xs text-amber-300">
                    Missing: this build was deleted. Choose another one or None.
                  </p>
                )}
                {chosen && !chosen.validation.valid && (
                  <p className="mt-1 text-xs text-amber-300">
                    This build has problems to fix before the loadout can be shared.
                  </p>
                )}
                {options.length === 0 && !chosenId && (
                  <p className="mt-1 text-xs text-slate-500">
                    No saved {LOADOUT_SLOT_LABELS[slot].toLowerCase()} builds yet.
                  </p>
                )}
              </div>
              {chosen && (
                <Link
                  href={builderHref(chosen)}
                  aria-label={`Open ${chosen.name} in the builder`}
                  className={plainButton}
                >
                  Open build
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-6">
        <LoadoutTogether builds={builds} byId={byId} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || !name.trim() || busy !== null}
          className={primaryButton}
        >
          {busy === "save" ? "Saving…" : dirty ? "Save loadout" : "Saved"}
        </button>
        <button type="button" onClick={remove} disabled={busy !== null} className={dangerButton}>
          {busy === "delete" ? "Deleting…" : "Delete loadout"}
        </button>
      </div>

      <section aria-labelledby="sharing-heading" className="hud mt-8 p-4">
        <h2 id="sharing-heading" className="hud-title">
          Sharing
        </h2>
        <p className="mt-2 max-w-prose text-sm text-slate-300">
          Sharing makes a copy of each build, so the shared loadout stays as it is now even when you
          change your builds. Anyone with the link can see it; it isn&apos;t listed anywhere.
        </p>
        {dirty && <p className="mt-2 text-sm text-amber-300">Save your changes before sharing.</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={share}
            disabled={dirty || busy !== null}
            className={shared ? plainButton : primaryButton}
          >
            {busy === "share" ? "Sharing…" : shared ? "Update shared copy" : "Share by link"}
          </button>
          {shared && (
            <>
              <Link href={`/community/loadouts/${props.initial.id}`} className={plainButton}>
                Shared page
              </Link>
              <CopyLinkButton path={`/community/loadouts/${props.initial.id}`} />
              <button
                type="button"
                onClick={unshare}
                disabled={busy !== null}
                className={dangerButton}
              >
                {busy === "unshare" ? "Stopping…" : "Stop sharing"}
              </button>
            </>
          )}
        </div>
      </section>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mt-4 text-sm ${message.ok ? "text-emerald-300" : "text-rose-300"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
