"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LoadoutSummary, LoadoutWeaponSummary } from "@cephalon-forge/build-engine";
import {
  buildItemId,
  buildKind,
  LOADOUT_SLOT_LABELS,
  LOADOUT_SLOTS,
  type Loadout,
  type LoadoutSlot,
  type SavedBuild,
} from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { fieldClass } from "@/features/community/styles";
import { listAllMyBuilds } from "@/services/builds";
import { listMyLoadouts } from "@/services/loadouts";
import { itemName, type ItemNames } from "./fits";
import { useLoadoutSummary, type SummaryState } from "./LoadoutTogether";

type State =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; loadouts: Loadout[]; builds: SavedBuild[] };

const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

/** Keyed by account, so one account's loadouts are never shown to the next. */
export function CompareLoadouts(props: { names: ItemNames }) {
  const { user } = useAuth();
  return <AccountCompare key={user?.uid ?? "signed-out"} {...props} />;
}

function AccountCompare({ names }: { names: ItemNames }) {
  const { user, ready } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    Promise.all([listMyLoadouts(user.uid), listAllMyBuilds(user.uid)])
      .then(([loadouts, builds]) => !cancelled && setState({ kind: "ready", loadouts, builds }))
      .catch(() => !cancelled && setState({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  if (!ready) return <p className="text-slate-400">Loading…</p>;
  if (!user) {
    return (
      <p className="text-slate-300">
        <Link href="/sign-in?next=/loadouts/compare" className="text-cyan-300 hover:underline">
          Sign in
        </Link>{" "}
        to compare your loadouts.
      </p>
    );
  }
  if (state.kind === "loading") {
    return (
      <p className="text-slate-400" role="status">
        Loading your loadouts…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <p className="text-rose-300" role="alert">
        Your loadouts couldn&apos;t be loaded.
      </p>
    );
  }
  if (state.loadouts.length < 2) {
    return (
      <p className="text-slate-300">
        Make at least two{" "}
        <Link href="/loadouts" className="text-cyan-300 hover:underline">
          loadouts
        </Link>{" "}
        to compare them.
      </p>
    );
  }
  return <Comparison loadouts={state.loadouts} builds={state.builds} names={names} />;
}

function Comparison(props: { loadouts: Loadout[]; builds: SavedBuild[]; names: ItemNames }) {
  const { loadouts, names } = props;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const byId = useMemo(() => new Map(props.builds.map((b) => [b.id, b])), [props.builds]);
  const find = (id: string | null) => loadouts.find((l) => l.id === id);
  const a = find(params.get("a")) ?? loadouts[0]!;
  const b = find(params.get("b")) ?? loadouts.find((l) => l.id !== a.id)!;
  const summaryA = useLoadoutSummary(a.builds, byId);
  const summaryB = useLoadoutSummary(b.builds, byId);

  function choose(side: "a" | "b", id: string) {
    const next = new URLSearchParams({ a: a.id, b: b.id });
    next.set(side, id);
    router.replace(`${pathname}?${next.toString()}`);
  }

  const picker = (side: "a" | "b", value: Loadout) => (
    <label className="block min-w-0 flex-1 basis-56 text-sm text-slate-300">
      Loadout {side.toUpperCase()}
      <select
        value={value.id}
        onChange={(e) => choose(side, e.target.value)}
        className={fieldClass}
      >
        {loadouts.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );

  const label = (loadout: Loadout, slot: LoadoutSlot) => {
    const id = loadout.builds[slot];
    if (!id) return <span className="text-slate-500">None</span>;
    const build = byId.get(id);
    if (!build) return <span className="text-amber-300">Missing build</span>;
    return (
      <>
        <span className="block text-slate-100">{build.name}</span>
        <span className="text-xs text-slate-400">
          {itemName(names, buildKind(build), buildItemId(build))}
        </span>
      </>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {picker("a", a)}
        {picker("b", b)}
      </div>
      <div className="hud overflow-x-auto p-4">
        <table className="w-full min-w-[32rem] text-sm">
          <caption className="sr-only">
            {a.name} and {b.name}, slot by slot
          </caption>
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th scope="col" className="pb-1 font-normal">
                Slot
              </th>
              <th scope="col" className="pb-1 font-normal">
                {a.name}
              </th>
              <th scope="col" className="pb-1 font-normal">
                {b.name}
              </th>
            </tr>
          </thead>
          <tbody>
            {LOADOUT_SLOTS.map((slot) => {
              const same = (a.builds[slot] ?? null) === (b.builds[slot] ?? null);
              return (
                <tr key={slot} className="border-t border-slate-800 align-top">
                  <th scope="row" className="py-2 pr-3 text-left font-normal text-slate-400">
                    {LOADOUT_SLOT_LABELS[slot]}
                    {same && a.builds[slot] && (
                      <span className="block text-xs text-slate-500">Same build</span>
                    )}
                  </th>
                  <td className="py-2 pr-3">{label(a, slot)}</td>
                  <td className="py-2">{label(b, slot)}</td>
                </tr>
              );
            })}
            <WeaponNumbers a={summaryA} b={summaryB} />
          </tbody>
        </table>
      </div>
      <NotesSide a={a} b={b} summaryA={summaryA} summaryB={summaryB} />
    </div>
  );
}

/** Each weapon slot's average hit and burst DPS with the aura, side by side. */
function WeaponNumbers({ a, b }: { a: SummaryState; b: SummaryState }) {
  if (a.kind !== "ready" || b.kind !== "ready") {
    if (a.kind === "error" || b.kind === "error") {
      return (
        <tr>
          <td colSpan={3} className="pt-3 text-rose-300">
            The weapon numbers couldn&apos;t be worked out.
          </td>
        </tr>
      );
    }
    return null;
  }
  const slots = [
    "primary",
    "secondary",
    "melee",
    "heavyWeapon",
    "companionWeapon",
    "archGun",
    "archMelee",
  ] as const;
  const of = (s: LoadoutSummary, slot: string) => s.weapons.find((w) => w.slot === slot);
  const cell = (w: LoadoutWeaponSummary | undefined, other: LoadoutWeaponSummary | undefined) => {
    if (!w) return <span className="text-slate-500">—</span>;
    const dps = w.with.burstDps ?? w.with.averageShot;
    const otherDps = other ? (other.with.burstDps ?? other.with.averageShot) : null;
    const better = otherDps !== null && dps > otherDps * 1.005;
    return (
      <span className={`font-mono ${better ? "text-emerald-300" : "text-slate-200"}`}>
        {whole.format(dps)}
        <span className="text-xs text-slate-400">
          {w.with.burstDps !== null ? " DPS" : " per hit"}
        </span>
      </span>
    );
  };
  return (
    <>
      <tr>
        <th
          colSpan={3}
          scope="colgroup"
          className="pt-4 pb-1 text-left text-xs font-normal text-slate-400"
        >
          Damage with each Warframe&apos;s aura (burst DPS, or per hit for melee)
        </th>
      </tr>
      {slots.map((slot) => {
        const wa = of(a.summary, slot);
        const wb = of(b.summary, slot);
        if (!wa && !wb) return null;
        return (
          <tr key={`dps-${slot}`} className="border-t border-slate-800">
            <th scope="row" className="py-2 pr-3 text-left font-normal text-slate-400">
              {LOADOUT_SLOT_LABELS[slot]}
            </th>
            <td className="py-2 pr-3">{cell(wa, wb)}</td>
            <td className="py-2">{cell(wb, wa)}</td>
          </tr>
        );
      })}
    </>
  );
}

function NotesSide(props: {
  a: Loadout;
  b: Loadout;
  summaryA: SummaryState;
  summaryB: SummaryState;
}) {
  const sides = [
    [props.a, props.summaryA],
    [props.b, props.summaryB],
  ] as const;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {sides.map(([loadout, summary], i) => (
        <section key={i} aria-label={`Notes for ${loadout.name}`} className="hud p-4 text-sm">
          <h2 className="hud-title">{loadout.name}</h2>
          {summary.kind === "ready" ? (
            <ul className="mt-2 space-y-2">
              {summary.summary.notes.map((n) => (
                <li key={n.id}>
                  <span className="text-slate-100">{n.text}</span>
                  <span className="block text-xs text-slate-400">{n.reason}</span>
                </li>
              ))}
              {summary.summary.notes.length === 0 && <li className="text-slate-400">No notes.</li>}
            </ul>
          ) : (
            <p className="mt-2 text-slate-400">
              {summary.kind === "error"
                ? "Couldn't be worked out."
                : summary.kind === "idle"
                  ? "No builds chosen yet."
                  : "Working it out…"}
            </p>
          )}
          <Link
            href={`/loadouts/${loadout.id}`}
            className="mt-3 inline-block text-cyan-300 hover:underline"
          >
            Open {loadout.name}
          </Link>
        </section>
      ))}
    </div>
  );
}
