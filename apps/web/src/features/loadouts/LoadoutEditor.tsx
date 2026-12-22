"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  buildItemId,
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
import { artFolderFor, builderPath } from "@/features/community/items";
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
import { fitsSlot, itemName, slotKind, type ItemNames } from "./fits";
import { LoadoutTogether } from "./LoadoutTogether";
import { isLoadoutSlot, withLoadoutReturn } from "./returnTo";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      loadout: Loadout;
      builds: SavedBuild[];
      sharedAt: number | null;
      notice: Notice | null;
      /** Bumped when a build comes back from the builder, so the editor starts afresh. */
      version: number;
    };

type Notice = { ok: boolean; text: string };

/** Keyed by account and loadout, so nothing carries over from one to the next. */
export function LoadoutEditor(props: { loadoutId: string; names: ItemNames }) {
  const { user } = useAuth();
  return <AccountLoadout key={`${user?.uid ?? "signed-out"}/${props.loadoutId}`} {...props} />;
}

function AccountLoadout({ loadoutId, names }: { loadoutId: string; names: ItemNames }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  // Back from a builder opened from a slot: that build goes in the slot, then the address is
  // tidied so a reload doesn't do it again. Next may show a kept copy of this page, so this
  // follows the address rather than reading it once.
  const returnSlot = params.get("slot");
  const returnBuild = params.get("build");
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
      .then(async ([loadout, builds, shared]) => {
        if (cancelled) return;
        if (!loadout) {
          setState({ kind: "missing" });
          return;
        }
        const slot = returnSlot;
        const buildId = returnBuild;
        const build = buildId ? builds.find((b) => b.id === buildId) : undefined;
        let notice: Notice | null = null;
        if (
          isLoadoutSlot(slot) &&
          build &&
          fitsSlot(build, slot, new Set(names.companionWeaponIds))
        ) {
          const where = `the ${LOADOUT_SLOT_LABELS[slot]} slot`;
          if (loadout.builds[slot] === build.id) {
            notice = { ok: true, text: `"${build.name}" is in ${where}.` };
          } else {
            const request = { name: loadout.name, builds: { ...loadout.builds, [slot]: build.id } };
            try {
              await updateLoadout(loadout.id, request);
              loadout = { ...loadout, ...request };
              notice = { ok: true, text: `Added "${build.name}" to ${where}.` };
            } catch (err) {
              notice = { ok: false, text: buildErrorMessage(err) };
            }
          }
        }
        if (cancelled) return;
        setState((prev) => {
          const before = prev.kind === "ready" ? prev : null;
          return {
            kind: "ready",
            loadout,
            builds,
            sharedAt: shared,
            notice: notice ?? before?.notice ?? null,
            version: (before?.version ?? 0) + (notice ? 1 : 0),
          };
        });
        // Only once the build is in: tidying the address loads the loadout again.
        if (slot || buildId) router.replace(`/loadouts/${loadoutId}`, { scroll: false });
      })
      .catch(
        () =>
          !cancelled && setState({ kind: "error", message: "This loadout couldn't be loaded." }),
      );
    return () => {
      cancelled = true;
    };
  }, [ready, user, loadoutId, returnSlot, returnBuild, router, names]);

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
      key={state.version}
      uid={user.uid}
      initial={state.loadout}
      builds={state.builds}
      initialSharedAt={state.sharedAt}
      notice={state.notice}
      names={names}
    />
  );
}

function Editor(props: {
  uid: string;
  initial: Loadout;
  builds: SavedBuild[];
  initialSharedAt: number | null;
  notice: Notice | null;
  names: ItemNames;
}) {
  const { names } = props;
  const router = useRouter();
  const [saved, setSaved] = useState({ name: props.initial.name, builds: props.initial.builds });
  const [name, setName] = useState(saved.name);
  const [builds, setBuilds] = useState<LoadoutBuilds>(saved.builds);
  const [shared, setShared] = useState(props.initialSharedAt);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Notice | null>(props.notice);

  const byId = useMemo(() => new Map(props.builds.map((b) => [b.id, b])), [props.builds]);
  // The item picked in each slot. A slot can have an item without a build yet: it isn't saved
  // until a build is chosen.
  const [items, setItems] = useState<Partial<Record<LoadoutSlot, string>>>(() => {
    const picked: Partial<Record<LoadoutSlot, string>> = {};
    for (const slot of LOADOUT_SLOTS) {
      const build = byId.get(saved.builds[slot] ?? "");
      if (build) picked[slot] = buildItemId(build);
    }
    return picked;
  });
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

  function pickItem(slot: LoadoutSlot, itemId: string) {
    setItems((i) => ({ ...i, [slot]: itemId || undefined }));
    const current = byId.get(builds[slot] ?? "");
    if (current && buildItemId(current) === itemId) return;
    // A build for another item doesn't fit; one saved build for this item is the obvious pick.
    const forItem = itemId
      ? props.builds.filter((b) => buildItemId(b) === itemId && fitsSlot(b, slot, companionWeapons))
      : [];
    choose(slot, forItem.length === 1 ? forItem[0].id : "");
  }

  /** Opens a builder from a slot, saving the loadout first so nothing chosen here is lost. */
  async function openBuilder(href: string) {
    if (dirty) {
      if (!name.trim()) {
        setMessage({ ok: false, text: "Give the loadout a name first." });
        return;
      }
      setBusy("open");
      setMessage(null);
      try {
        const request = { name: name.trim(), builds };
        await updateLoadout(props.initial.id, request);
        setSaved(request);
      } catch (err) {
        setMessage({ ok: false, text: buildErrorMessage(err) });
        setBusy(null);
        return;
      }
    }
    router.push(href);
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
        Pick what goes in each slot, then one of its saved builds, or make a new one. A loadout uses
        your saved builds: change a build and every loadout with it changes too.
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
        {LOADOUT_SLOTS.map((slot) => (
          <SlotRow
            key={slot}
            slot={slot}
            loadoutId={props.initial.id}
            names={names}
            builds={props.builds}
            companionWeapons={companionWeapons}
            itemId={items[slot] ?? ""}
            chosenId={builds[slot]}
            chosen={byId.get(builds[slot] ?? "")}
            busy={busy !== null}
            onItem={(itemId) => pickItem(slot, itemId)}
            onBuild={(buildId) => choose(slot, buildId)}
            onOpen={openBuilder}
          />
        ))}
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

function SlotRow(props: {
  slot: LoadoutSlot;
  loadoutId: string;
  names: ItemNames;
  builds: SavedBuild[];
  companionWeapons: Set<string>;
  itemId: string;
  chosenId: string | undefined;
  chosen: SavedBuild | undefined;
  busy: boolean;
  onItem: (itemId: string) => void;
  onBuild: (buildId: string) => void;
  onOpen: (href: string) => void;
}) {
  const { slot, names, itemId, chosenId, chosen } = props;
  const kind = slotKind(slot);
  const label = LOADOUT_SLOT_LABELS[slot];
  const nameOf = (id: string) => itemName(names, kind, id);
  const fitting = props.builds.filter((b) => fitsSlot(b, slot, props.companionWeapons));
  const withBuilds = new Set(fitting.map(buildItemId));
  const all = names.slotItems[slot];
  const mine = all.filter((id) => withBuilds.has(id));
  const others = mine.length ? all.filter((id) => !withBuilds.has(id)) : all;
  const forItem = fitting.filter((b) => buildItemId(b) === itemId);
  const from = { loadoutId: props.loadoutId, slot };
  const open = (href: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    // A plain click saves the loadout's unsaved choices first; other clicks open as usual.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    props.onOpen(href);
  };
  const itemSelect = `slot-${slot}`;
  const buildSelect = `slot-${slot}-build`;
  const missing = Boolean(chosenId && !chosen);

  return (
    <li className="hud flex flex-wrap items-start gap-3 p-3">
      <div className="h-14 w-14 shrink-0">
        {itemId && (
          <GameArt
            folder={artFolderFor(kind)}
            id={itemId}
            className="h-14 w-14 object-contain object-bottom"
          />
        )}
      </div>
      <div className="grid min-w-0 flex-1 basis-56 gap-2 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor={itemSelect} className="block text-xs text-slate-400">
            {label}
          </label>
          <select
            id={itemSelect}
            value={itemId}
            onChange={(e) => props.onItem(e.target.value)}
            className={fieldClass}
          >
            <option value="">None</option>
            {mine.length > 0 && (
              <optgroup label="With your builds">
                {mine.map((id) => (
                  <option key={id} value={id}>
                    {nameOf(id)}
                  </option>
                ))}
              </optgroup>
            )}
            {mine.length > 0 ? (
              <optgroup label="Everything else">
                {others.map((id) => (
                  <option key={id} value={id}>
                    {nameOf(id)}
                  </option>
                ))}
              </optgroup>
            ) : (
              others.map((id) => (
                <option key={id} value={id}>
                  {nameOf(id)}
                </option>
              ))
            )}
          </select>
        </div>
        {itemId && (
          <div className="min-w-0">
            <label htmlFor={buildSelect} className="block text-xs text-slate-400">
              {label} build
            </label>
            <select
              id={buildSelect}
              value={chosen ? chosen.id : ""}
              onChange={(e) => props.onBuild(e.target.value)}
              className={fieldClass}
            >
              <option value="">{forItem.length ? "Choose a build" : "No saved builds yet"}</option>
              {forItem.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="sm:col-span-2">
          {missing && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-amber-300">
              Missing: this build was deleted. Choose another one, or clear the slot.
              <button
                type="button"
                onClick={() => props.onBuild("")}
                aria-label={`Clear the ${label} slot`}
                className={plainButton}
              >
                Clear slot
              </button>
            </p>
          )}
          {chosen && !chosen.validation.valid && (
            <p className="text-xs text-amber-300">
              This build has problems to fix before the loadout can be shared.
            </p>
          )}
          {itemId && !chosen && !missing && (
            <p className="text-xs text-slate-500">
              {forItem.length
                ? `Choose one of your ${nameOf(itemId)} builds, or make a new one.`
                : `Make a ${nameOf(itemId)} build and it goes in this slot.`}
            </p>
          )}
        </div>
      </div>
      {itemId && (
        <div className="flex shrink-0 flex-wrap gap-2 self-center">
          {chosen && (
            <Link
              href={withLoadoutReturn(builderHref(chosen), from)}
              onClick={open(withLoadoutReturn(builderHref(chosen), from))}
              aria-label={`Edit ${chosen.name} in the builder`}
              aria-disabled={props.busy || undefined}
              className={plainButton}
            >
              Edit build
            </Link>
          )}
          <Link
            href={withLoadoutReturn(builderPath(kind, itemId), from)}
            onClick={open(withLoadoutReturn(builderPath(kind, itemId), from))}
            aria-label={`New ${nameOf(itemId)} build`}
            aria-disabled={props.busy || undefined}
            className={chosen ? plainButton : primaryButton}
          >
            New build
          </Link>
        </div>
      )}
    </li>
  );
}
