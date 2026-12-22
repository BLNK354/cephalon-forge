"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  LOADOUT_GOALS,
  LOADOUT_NAME_MAX,
  LOADOUT_SLOT_LABELS,
  LOADOUT_SLOTS,
  type LoadoutBuilds,
  type LoadoutGoal,
  type LoadoutSlot,
} from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { fieldClass, plainButton, primaryButton } from "@/features/community/styles";
import type { LoadoutRequestReply } from "@/lib/buildRequest/loadoutRequest";
import type { MadeLoadoutPieceReply, MakeLoadoutReply } from "@/lib/makeLoadout";
import {
  buildErrorMessage,
  createArchwingBuild,
  createBuild,
  createCompanionBuild,
  createWeaponBuild,
} from "@/services/builds";
import { createLoadout } from "@/services/loadouts";
import type { MakerItems } from "./makerItems";

const MAX_TEXT = 300;

type Made = MakeLoadoutReply & { goal: LoadoutGoal };

/**
 * Makes a whole loadout for one goal: the player names the items (or types a request the AI
 * reads into them), each piece is made by its own build maker, and saving keeps every build
 * and puts them together as a loadout.
 */
export function MakeLoadout({ items }: { items: MakerItems }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [chosen, setChosen] = useState<Partial<Record<LoadoutSlot, string>>>({});
  const [goal, setGoal] = useState<LoadoutGoal>("general");
  const [maxForma, setMaxForma] = useState(3);
  const [text, setText] = useState("");
  const [reading, setReading] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<"read" | "make" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nameOf = (slot: LoadoutSlot, id: string) =>
    items[slot].find((i) => i.id === id)?.name ?? id;

  async function readRequest(e: FormEvent) {
    e.preventDefault();
    if (!user || !text.trim()) return;
    setBusy("read");
    setError(null);
    setReading(null);
    try {
      const res = await fetch("/api/loadout-request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({ text }),
      });
      const reply = (await res.json().catch(() => ({}))) as LoadoutRequestReply;
      if ("error" in reply || !res.ok) {
        setError(("error" in reply && reply.error) || "Something went wrong. Please try again.");
      } else if ("offTopic" in reply) {
        setReading(
          `That doesn't read as a loadout request. Name a Warframe, weapons or a goal. ${reply.left} typed requests left today.`,
        );
      } else {
        const r = reply.request;
        setChosen(Object.fromEntries(Object.entries(r.items).map(([slot, n]) => [slot, n.id])));
        if (r.goal) setGoal(r.goal);
        if (r.maxForma !== null) setMaxForma(r.maxForma);
        setMade(null);
        const unknown = r.unknown.length
          ? ` Not found in the game data: ${r.unknown.join(", ")}.`
          : "";
        setReading(
          `Read. Check the choices below, then make the loadout.${unknown} ${reply.left} typed requests left today.`,
        );
      }
    } catch {
      setError("Couldn't reach the site. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function make(e: FormEvent) {
    e.preventDefault();
    setBusy("make");
    setError(null);
    try {
      const res = await fetch("/api/make-loadout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, items: chosen, maxForma }),
      });
      if (!res.ok) throw new Error();
      const reply = (await res.json()) as MakeLoadoutReply;
      setMade({ ...reply, goal });
      const warframe = chosen.warframe ? `${nameOf("warframe", chosen.warframe)} ` : "";
      setName(`${warframe}${LOADOUT_GOALS[goal]} loadout`.slice(0, LOADOUT_NAME_MAX));
    } catch {
      setError("The loadout couldn't be made. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!user || !made) return;
    setBusy("save");
    setError(null);
    try {
      const builds: LoadoutBuilds = {};
      for (const piece of made.pieces) builds[piece.slot] = await saveBuild(user.uid, piece);
      const id = await createLoadout(user.uid, { name: name.trim(), builds });
      router.push(`/loadouts/${id}`);
    } catch (err) {
      setError(buildErrorMessage(err));
      setBusy(null);
    }
  }

  async function saveBuild(uid: string, piece: MadeLoadoutPieceReply) {
    const buildName = `${nameOf(piece.slot, piece.itemId)} (${LOADOUT_GOALS[made!.goal]})`.slice(
      0,
      80,
    );
    const common = {
      name: buildName,
      gameDataVersion: piece.gameDataVersion,
      configuration: piece.configuration,
    };
    const check = { valid: piece.valid, errors: piece.errors, warnings: piece.warnings };
    if (piece.kind === "warframe") {
      return createBuild(uid, { ...common, warframeId: piece.itemId }, check);
    }
    if (piece.kind === "companion") {
      return createCompanionBuild(
        uid,
        { ...common, kind: "companion", itemId: piece.itemId },
        check,
      );
    }
    if (piece.kind === "archwing" || piece.kind === "necramech") {
      return createArchwingBuild(uid, { ...common, kind: piece.kind, itemId: piece.itemId }, check);
    }
    return createWeaponBuild(uid, { ...common, kind: piece.kind, itemId: piece.itemId }, check);
  }

  if (!ready) return <p className="text-slate-400">Loading…</p>;
  if (!user) {
    return (
      <p className="text-slate-300">
        <Link href="/sign-in?next=/loadouts/make" className="text-cyan-300 hover:underline">
          Sign in
        </Link>{" "}
        to make a loadout. The builds and the loadout are saved to your account.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={readRequest} className="hud space-y-3 p-4">
        <label className="block text-sm text-slate-300">
          Describe the loadout
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_TEXT}
            rows={2}
            placeholder="Steel Path survival loadout for Saryn Prime with Kuva Nukor, Carrier Prime and Kuva Ayanga"
            className={fieldClass}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy !== null || !text.trim()} className={plainButton}>
            {busy === "read" ? "Reading…" : "Read my request"}
          </button>
          <span className="text-xs text-slate-400">
            The AI only fills in the choices below. Nothing is made until you press Make loadout.
          </span>
        </div>
        {reading && (
          <p role="status" className="text-sm text-slate-300">
            {reading}
          </p>
        )}
      </form>

      <form onSubmit={make} className="hud space-y-4 p-4">
        <div className="flex flex-wrap gap-3">
          <label className="min-w-0 flex-1 basis-48 text-sm text-slate-300">
            Goal
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value as LoadoutGoal)}
              className={fieldClass}
            >
              {Object.entries(LOADOUT_GOALS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="w-40 text-sm text-slate-300">
            Most Forma per build
            <input
              type="number"
              min={0}
              max={10}
              value={maxForma}
              onChange={(e) => setMaxForma(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
              className={fieldClass}
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {LOADOUT_SLOTS.filter((slot) => items[slot].length > 0).map((slot) => (
            <label key={slot} className="block text-sm text-slate-300">
              {LOADOUT_SLOT_LABELS[slot]}
              <select
                aria-label={LOADOUT_SLOT_LABELS[slot]}
                value={chosen[slot] ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  setChosen((c) => {
                    const next = { ...c };
                    if (value) next[slot] = value;
                    else delete next[slot];
                    return next;
                  });
                }}
                className={fieldClass}
              >
                <option value="">None</option>
                {items[slot].map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button
          type="submit"
          disabled={busy !== null || Object.keys(chosen).length === 0}
          className={primaryButton}
        >
          {busy === "make" ? "Making…" : "Make loadout"}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}

      {made && (
        <section aria-label="The made loadout" className="space-y-4">
          <h2 className="text-xl font-semibold text-slate-50">
            {LOADOUT_GOALS[made.goal]} loadout
          </h2>
          <ul className="space-y-3">
            {made.pieces.map((p) => (
              <li key={p.slot} className="hud p-4 text-sm">
                <h3 className="font-medium text-slate-100">
                  <span className="text-slate-400">{LOADOUT_SLOT_LABELS[p.slot]}:</span>{" "}
                  {nameOf(p.slot, p.itemId)}
                  <span className="text-slate-400"> · {p.goalLabel}</span>
                </h3>
                <p className="mt-1 text-slate-300">{p.why}</p>
                <p className="mt-2 text-xs text-slate-400">
                  {p.modNames.join(", ") || "No mods"} · {p.forma} Forma
                </p>
                {!p.valid && (
                  <p className="mt-1 text-xs text-amber-300">
                    {p.errors.map((e) => e.message).join(" ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {made.skipped.length > 0 && (
            <ul className="text-sm text-amber-300">
              {made.skipped.map((s) => (
                <li key={s.slot}>
                  {LOADOUT_SLOT_LABELS[s.slot]}: {s.reason}
                </li>
              ))}
            </ul>
          )}
          {made.pieces.length > 0 && (
            <form onSubmit={save} className="hud flex flex-wrap items-end gap-3 p-4">
              <label className="min-w-0 flex-1 basis-60 text-sm text-slate-300">
                Loadout name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={LOADOUT_NAME_MAX}
                  className={fieldClass}
                />
              </label>
              <button
                type="submit"
                disabled={busy !== null || !name.trim() || made.pieces.some((p) => !p.valid)}
                className={primaryButton}
              >
                {busy === "save" ? "Saving…" : "Save the builds and loadout"}
              </button>
              <p className="basis-full text-xs text-slate-400">
                Each build is saved to My builds, and the loadout shows how they work together.
              </p>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
