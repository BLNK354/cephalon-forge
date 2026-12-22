"use client";

import { BuilderSkeleton } from "@/components/builder/BuilderSkeleton";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  AMP_ARCANE_SLOTS,
  AMP_CALCULATION_VERSION,
  OPERATOR_ARCANE_SLOTS,
  ampScore,
  calculateAmpBuild,
  createAmpConfiguration,
  makeAmpBuilds,
  type AmpCatalog,
  type AmpFireResult,
  type AmpMakerGoal,
} from "@cephalon-forge/build-engine";
import type {
  AmpPart,
  BuildConfiguration,
  FocusNodeGroup,
  FocusSchool,
  OperatorArcane,
} from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { IssuesPanel } from "@/components/builder/StatusPanels";
import { useAuth } from "@/features/authentication/AuthProvider";
import { BackToLoadout } from "@/components/builder/BackToLoadout";
import { keepLoadoutReturn } from "@/features/loadouts/returnTo";
import { ampName } from "@/features/operator/ampName";
import { builderHref } from "@/features/saved-builds/builderHref";
import {
  buildErrorMessage,
  createAmpBuild,
  deleteBuild,
  getMySavedBuild,
  updateAmpBuild,
} from "@/services/builds";

interface Props {
  prism: AmpPart;
  parts: AmpPart[];
  arcanes: OperatorArcane[];
  schools: FocusSchool[];
  gameDataVersion: string;
}

interface Saved {
  buildId: string;
  ownerId: string;
  gameDataVersion: string;
  calculationVersion: string;
}

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percent = (v: number) => `${decimal.format(v * 100)}%`;

const select =
  "mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60";
const button =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60";

const SLOT_LABEL: Record<string, string> = {
  "amp-1": "Amp arcane 1",
  "amp-2": "Amp arcane 2 (needs the Amp Arcane Adapter)",
  "operator-1": "Operator arcane 1",
  "operator-2": "Operator arcane 2",
};

const GROUP_LABEL: Record<FocusNodeGroup, string> = {
  waybound: "Way-bound (works with any school once unlocked)",
  passive: "Passives",
  ability: "Ability upgrades",
  tauron: "Tauron Strike",
};

export function AmpEditor(props: Props) {
  return (
    <Suspense fallback={<BuilderSkeleton />}>
      <Editor {...props} />
    </Suspense>
  );
}

function Editor({ prism, parts, arcanes, schools, gameDataVersion }: Props) {
  const catalog: AmpCatalog = useMemo(
    () => ({
      parts: new Map(parts.map((p) => [p.id, p])),
      arcanes: new Map(arcanes.map((a) => [a.id, a])),
      schools: new Map(schools.map((s) => [s.id, s])),
    }),
    [parts, arcanes, schools],
  );
  const title = ampName(prism.name);
  const fresh = useCallback(() => createAmpConfiguration(prism, catalog), [prism, catalog]);
  const [configuration, setConfiguration] = useState<BuildConfiguration>(fresh);
  const [name, setName] = useState(`${title} build`);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [dirty, setDirty] = useState(false);
  const result = useMemo(
    () => calculateAmpBuild({ prismId: prism.id, configuration }, catalog),
    [prism.id, configuration, catalog],
  );

  const onLoad = useCallback((s: Saved, loadedName: string, loadedConfig: BuildConfiguration) => {
    setSaved(s);
    setName(loadedName);
    setConfiguration(loadedConfig);
    setDirty(false);
  }, []);
  const onNew = useCallback(() => {
    setSaved(null);
    setConfiguration(fresh());
    setName(`${title} build`);
    setDirty(false);
  }, [fresh, title]);

  const change = (next: BuildConfiguration) => {
    setConfiguration(next);
    setDirty(true);
  };
  const amp = configuration.amp ?? fresh().amp!;
  const setAmp = (patch: Partial<typeof amp>) =>
    change({ ...configuration, amp: { ...amp, ...patch } });
  const setArcane = (slotId: string, arcaneId: string | null, rank: number) =>
    change({
      ...configuration,
      arcanes: configuration.arcanes.map((s) =>
        s.slotId === slotId ? { slotId, arcaneId, rank } : s,
      ),
    });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex items-end gap-4">
          <GameArt folder="amp-parts" id={prism.id} eager className="h-20 w-20 object-contain" />
          <div>
            <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
              <Link href="/operator" className="hover:text-cyan-300">
                Operator and Amps
              </Link>{" "}
              / <span className="text-slate-300">{title}</span>
            </nav>
            <h1 className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
              {title}
            </h1>
          </div>
        </div>
        <SaveControls
          prism={prism}
          name={name}
          setName={(n) => {
            setName(n);
            setDirty(true);
          }}
          configuration={configuration}
          result={result}
          saved={saved}
          dirty={dirty}
          gameDataVersion={gameDataVersion}
          onSaved={(s, newName) => {
            setSaved(s);
            if (newName) setName(newName);
            setDirty(false);
          }}
          onDeleted={() => {
            setSaved(null);
            setConfiguration(fresh());
            setDirty(false);
          }}
        />
      </header>

      <BuildLoader
        prismId={prism.id}
        saved={saved}
        gameDataVersion={gameDataVersion}
        onLoad={onLoad}
        onNew={onNew}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-6">
          <section aria-labelledby="amp-parts-heading" className="hud space-y-3 p-4">
            <h2 id="amp-parts-heading" className="hud-title">
              Parts
            </h2>
            <PartRow label="Prism (first fire)" part={prism}>
              <p className="mt-1 text-sm text-slate-200">{prism.name}</p>
            </PartRow>
            {(["scaffold", "brace"] as const).map((kind) => {
              const options = parts.filter((p) => p.part === kind && p.mote === prism.mote);
              const chosen = catalog.parts.get(amp[kind]);
              return (
                <PartRow
                  key={kind}
                  label={kind === "scaffold" ? "Scaffold (second fire)" : "Brace (bonus)"}
                  part={chosen ?? null}
                >
                  <select
                    aria-label={kind === "scaffold" ? "Scaffold" : "Brace"}
                    value={amp[kind]}
                    disabled={prism.mote}
                    onChange={(e) => setAmp({ [kind]: e.target.value })}
                    className={select}
                  >
                    {options.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {kind === "brace" && chosen?.description && (
                    <p className="mt-1 text-xs text-slate-400">{chosen.description}</p>
                  )}
                </PartRow>
              );
            })}
            {prism.mote && (
              <p className="text-xs text-slate-400">
                The Mote Amp comes built, so its scaffold and brace can&apos;t be changed. It has no
                second fire.
              </p>
            )}
          </section>

          <section aria-labelledby="amp-arcanes-heading" className="hud space-y-3 p-4">
            <h2 id="amp-arcanes-heading" className="hud-title">
              Arcanes
            </h2>
            {[...AMP_ARCANE_SLOTS, ...OPERATOR_ARCANE_SLOTS].map((slotId) => {
              const equips = slotId.startsWith("amp") ? "amp" : "operator";
              const slot = configuration.arcanes.find((s) => s.slotId === slotId);
              const arcane = slot?.arcaneId ? catalog.arcanes.get(slot.arcaneId) : undefined;
              const shown = result.arcanes.find((a) => a.slotId === slotId);
              return (
                <div key={slotId}>
                  <label
                    htmlFor={`arcane-${slotId}`}
                    className="block text-xs font-medium text-slate-400"
                  >
                    {SLOT_LABEL[slotId]}
                  </label>
                  <div className="flex gap-2">
                    <select
                      id={`arcane-${slotId}`}
                      value={slot?.arcaneId ?? ""}
                      onChange={(e) => {
                        const next = catalog.arcanes.get(e.target.value);
                        setArcane(slotId, next?.id ?? null, next?.maxRank ?? 0);
                      }}
                      className={select}
                    >
                      <option value="">Empty</option>
                      {arcanes
                        .filter((a) => a.equips === equips)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                    {arcane && (
                      <select
                        aria-label={`${arcane.name} rank`}
                        value={slot?.rank ?? 0}
                        onChange={(e) => setArcane(slotId, arcane.id, Number(e.target.value))}
                        className={`${select} w-24 flex-none`}
                      >
                        {Array.from({ length: arcane.maxRank + 1 }, (_, r) => (
                          <option key={r} value={r}>
                            Rank {r}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {shown && (
                    <p className="mt-1 text-xs text-slate-400">
                      {shown.text}{" "}
                      <span className={shown.counted ? "text-emerald-300" : "text-slate-500"}>
                        {shown.counted ? "(counted)" : "(not in the numbers)"}
                      </span>
                    </p>
                  )}
                </div>
              );
            })}
          </section>

          <FocusPanel
            schools={schools}
            value={amp.focusSchool}
            onChange={(focusSchool) => setAmp({ focusSchool })}
          />
        </div>

        <div className="space-y-6">
          <section aria-labelledby="amp-energy-heading" className="hud p-4">
            <h2 id="amp-energy-heading" className="hud-title">
              Amp energy
            </h2>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
              <Stat label="Energy" value={decimal.format(result.energy.pool)} />
              <Stat
                label="Recharge delay"
                value={`${decimal.format(result.energy.rechargeDelay)} s`}
              />
              <Stat label="Recharge" value={`${decimal.format(result.energy.rechargeRate)}/s`} />
            </dl>
            {result.school?.id === "madurai" && (
              <p className="mt-2 text-xs text-slate-400">
                Counts Madurai&apos;s Inner Gaze (+40% energy) and Eternal Gaze (+60% recharge).
              </p>
            )}
          </section>
          {result.fires.map((f) => (
            <FirePanel key={f.mode} fire={f} />
          ))}
          <MakerPanel
            prism={prism}
            catalog={catalog}
            configuration={configuration}
            current={result}
            onApply={change}
          />
          <IssuesPanel result={result} />
        </div>
      </div>
    </div>
  );
}

function PartRow(props: { label: string; part: AmpPart | null; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      {props.part ? (
        <GameArt
          folder="amp-parts"
          id={props.part.id}
          className="h-12 w-12 flex-none object-contain"
        />
      ) : (
        <span className="h-12 w-12 flex-none" />
      )}
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-slate-400">{props.label}</span>
        {props.children}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="font-medium text-slate-100 tabular-nums">{value}</dd>
    </div>
  );
}

function FirePanel({ fire }: { fire: AmpFireResult }) {
  const id = `amp-fire-${fire.mode}`;
  return (
    <section aria-labelledby={id} className="hud p-4">
      <h2 id={id} className="hud-title">
        {fire.mode === "prism" ? "First fire" : "Second fire"}: {fire.part.name}
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        {fire.trigger} · {decimal.format(fire.shotsPerSecond)} shots a second ·{" "}
        {decimal.format(fire.energyPerShot)} energy a shot
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <Stat label="Damage per shot" value={number.format(fire.shotDamage)} />
        <Stat label="Average with crits" value={number.format(fire.averageShot)} />
        <Stat label="Per second, firing" value={number.format(fire.burstDps)} />
        <Stat
          label="Firing time"
          value={Number.isFinite(fire.fireTime) ? `${decimal.format(fire.fireTime)} s` : "—"}
        />
        <Stat label="Per second, over time" value={number.format(fire.sustainedDps)} />
      </dl>
      <table className="mt-4 w-full text-left text-xs">
        <caption className="sr-only">Hits of one shot</caption>
        <thead className="text-slate-400">
          <tr>
            <th className="py-1 font-medium">Hit</th>
            <th className="py-1 font-medium">Damage</th>
            <th className="py-1 font-medium">Crit</th>
            <th className="py-1 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="text-slate-200 tabular-nums">
          {fire.attacks.map((a) => (
            <tr key={a.name} className="border-t border-slate-800">
              <td className="py-1">
                {a.name}
                {a.multishot > 1 && ` ×${a.multishot}`}
                {a.range && <span className="text-slate-500"> · {decimal.format(a.range)} m</span>}
              </td>
              <td className="py-1">
                {Object.entries(a.damage)
                  .map(([type, v]) => `${number.format(v ?? 0)} ${type}`)
                  .join(", ")}
              </td>
              <td className="py-1">
                {percent(a.criticalChance)} ×{decimal.format(a.criticalMultiplier)}
              </td>
              <td className="py-1">{percent(a.statusChance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function FocusPanel(props: {
  schools: FocusSchool[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const school = props.schools.find((s) => s.id === props.value);
  const groups = (["waybound", "passive", "ability", "tauron"] as const).map((g) => ({
    group: g,
    nodes: school?.nodes.filter((n) => n.group === g) ?? [],
  }));
  return (
    <section aria-labelledby="focus-heading" className="hud space-y-3 p-4">
      <h2 id="focus-heading" className="hud-title">
        Focus school
      </h2>
      <select
        aria-label="Focus school"
        value={props.value ?? ""}
        onChange={(e) => props.onChange(e.target.value || null)}
        className={select}
      >
        <option value="">None chosen</option>
        {props.schools.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      {school && (
        <>
          <p className="text-sm text-slate-300">{school.description}</p>
          {groups
            .filter((g) => g.nodes.length > 0)
            .map((g) => (
              <details key={g.group} className="text-sm">
                <summary className="cursor-pointer text-slate-300">
                  {GROUP_LABEL[g.group]} ({g.nodes.length})
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-slate-400">
                  {g.nodes.map((n) => (
                    <li key={n.id}>
                      <span className="text-slate-200">{n.name}</span>
                      {n.description && `: ${n.description}`}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
        </>
      )}
    </section>
  );
}

const FIRE_GOALS: { value: AmpMakerGoal["fire"]; label: string }[] = [
  { value: "both", label: "Both fires" },
  { value: "prism", label: "First fire (prism)" },
  { value: "scaffold", label: "Second fire (scaffold)" },
];

function MakerPanel(props: {
  prism: AmpPart;
  catalog: AmpCatalog;
  configuration: BuildConfiguration;
  current: ReturnType<typeof calculateAmpBuild>;
  onApply: (c: BuildConfiguration) => void;
}) {
  const [goal, setGoal] = useState<AmpMakerGoal>({ fire: "both", metric: "sustained" });
  const [note, setNote] = useState<string | null>(null);
  const fires = props.prism.mote ? FIRE_GOALS.filter((g) => g.value === "prism") : FIRE_GOALS;
  const fire = props.prism.mote ? "prism" : goal.fire;

  function make() {
    const wanted = { ...goal, fire };
    const [best] = makeAmpBuilds(props.catalog, wanted, {
      prismId: props.prism.id,
      base: props.configuration,
    });
    if (!best) {
      setNote("Nothing could be made for this prism.");
      return;
    }
    const before = ampScore(props.current, wanted);
    props.onApply(best.configuration);
    const scaffold = props.catalog.parts.get(best.configuration.amp!.scaffold)?.name;
    const brace = props.catalog.parts.get(best.configuration.amp!.brace)?.name;
    const picked = best.configuration.arcanes
      .filter((a) => a.arcaneId && a.slotId.startsWith("amp"))
      .map((a) => props.catalog.arcanes.get(a.arcaneId!)?.name)
      .join(" and ");
    setNote(
      `${props.prism.mote ? "" : `${scaffold}, ${brace}`}${picked ? `${props.prism.mote ? "" : ", "}${picked}` : ""}: ${number.format(best.score)} a second (was ${number.format(before)}).`,
    );
  }

  return (
    <section aria-labelledby="amp-maker-heading" className="hud space-y-3 p-4">
      <h2 id="amp-maker-heading" className="hud-title">
        Make the strongest Amp
      </h2>
      <p className="text-xs text-slate-400">
        Tries every scaffold, brace and pair of Amp arcanes (at max rank) with this prism, and keeps
        your Focus school and Operator arcanes. Damage is counted without enemies, so Void
        conversion arcanes aren&apos;t picked.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-400">
          Aim for
          <select
            value={fire}
            disabled={props.prism.mote}
            onChange={(e) => setGoal({ ...goal, fire: e.target.value as AmpMakerGoal["fire"] })}
            className={select}
          >
            {fires.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-400">
          Damage
          <select
            value={goal.metric}
            onChange={(e) => setGoal({ ...goal, metric: e.target.value as AmpMakerGoal["metric"] })}
            className={select}
          >
            <option value="sustained">Over time (with recharging)</option>
            <option value="burst">While firing</option>
          </select>
        </label>
      </div>
      <button
        type="button"
        onClick={make}
        className={`${button} border-cyan-400 text-cyan-200 hover:bg-cyan-400/10`}
      >
        Make it
      </button>
      {note && (
        <p role="status" className="text-sm text-slate-300">
          {note}
        </p>
      )}
    </section>
  );
}

type Status =
  | { kind: "idle" }
  | { kind: "busy"; label: string }
  | { kind: "done"; text: string }
  | { kind: "error"; text: string };

function SaveControls(props: {
  prism: AmpPart;
  name: string;
  setName: (n: string) => void;
  configuration: BuildConfiguration;
  result: ReturnType<typeof calculateAmpBuild>;
  saved: Saved | null;
  dirty: boolean;
  gameDataVersion: string;
  onSaved: (s: Saved, newName?: string) => void;
  onDeleted: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { user, ready } = useAuth();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = status.kind === "busy";
  const { saved, dirty, result } = props;

  async function save(asCopy = false) {
    const trimmed = props.name.trim();
    if (!trimmed) {
      setStatus({ kind: "error", text: "Give the build a name first." });
      return;
    }
    if (!user) return;
    const request = {
      name: asCopy ? `${trimmed} (copy)`.slice(0, 80) : trimmed,
      kind: "amp" as const,
      itemId: props.prism.id,
      gameDataVersion: props.gameDataVersion,
      configuration: props.configuration,
    };
    setStatus({ kind: "busy", label: "Saving…" });
    try {
      let buildId: string;
      if (saved && !asCopy) {
        await updateAmpBuild(saved.buildId, request, result);
        buildId = saved.buildId;
      } else {
        buildId = await createAmpBuild(user.uid, request, result);
      }
      props.onSaved(
        {
          buildId,
          ownerId: user.uid,
          gameDataVersion: props.gameDataVersion,
          calculationVersion: AMP_CALCULATION_VERSION,
        },
        asCopy ? request.name : undefined,
      );
      setStatus({
        kind: "done",
        text: result.valid ? "Saved." : "Saved as a draft. It still has problems to fix.",
      });
      if (!saved || asCopy)
        router.replace(
          keepLoadoutReturn(`/builder/amp/${props.prism.id}?build=${buildId}`, search),
          { scroll: false },
        );
    } catch (err) {
      setStatus({ kind: "error", text: buildErrorMessage(err) });
    }
  }

  async function remove() {
    if (!saved || !window.confirm(`Delete "${props.name}"? This can't be undone.`)) return;
    setStatus({ kind: "busy", label: "Deleting…" });
    try {
      await deleteBuild(saved.buildId);
      props.onDeleted();
      setStatus({ kind: "idle" });
      router.push("/builds");
    } catch (err) {
      setStatus({ kind: "error", text: buildErrorMessage(err) });
    }
  }

  const statusText =
    status.kind === "busy"
      ? status.label
      : status.kind === "done" && saved && !dirty
        ? status.text
        : status.kind === "error"
          ? status.text
          : dirty
            ? "Unsaved changes"
            : saved
              ? "All changes saved"
              : "Not saved yet";

  return (
    <div className="w-full space-y-2 sm:w-auto">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
          <label htmlFor="build-name" className="block text-xs font-medium text-slate-400">
            Build name
          </label>
          <input
            id="build-name"
            value={props.name}
            maxLength={80}
            onChange={(e) => props.setName(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        {!ready ? null : user ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => save(false)}
              className={`${button} border-cyan-400 bg-cyan-400 font-medium text-slate-950 hover:bg-cyan-300`}
            >
              {saved ? "Save changes" : "Save build"}
            </button>
            {saved && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => save(true)}
                  className={`${button} border-slate-700 text-slate-200 hover:border-slate-500`}
                >
                  Save as copy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={remove}
                  className={`${button} border-slate-700 text-slate-300 hover:border-rose-400 hover:text-rose-200`}
                >
                  Delete
                </button>
              </>
            )}
          </>
        ) : (
          <Link
            href={`/sign-in?next=${encodeURIComponent(search ? `${pathname}?${search}` : pathname)}`}
            className={`${button} inline-flex items-center border-cyan-400 text-cyan-200 hover:bg-cyan-400/10`}
          >
            Sign in to save
          </Link>
        )}
      </div>
      <p
        role="status"
        className={`text-xs ${status.kind === "error" ? "text-rose-300" : "text-slate-500"}`}
      >
        {statusText}
      </p>
      <BackToLoadout buildId={saved?.buildId ?? null} dirty={dirty} />
    </div>
  );
}

/** Opens the saved build named in `?build=`, like the other builders. */
function BuildLoader(props: {
  prismId: string;
  saved: Saved | null;
  gameDataVersion: string;
  onLoad: (s: Saved, name: string, configuration: BuildConfiguration) => void;
  onNew: () => void;
}) {
  const buildId = useSearchParams().get("build");
  const router = useRouter();
  const { user, ready } = useAuth();
  const [failure, setFailure] = useState<{
    buildId: string;
    outcome: "not-found" | "error";
  } | null>(null);
  const { saved, onLoad, onNew, prismId } = props;

  // Never leave someone's saved build on screen after they sign out.
  useEffect(() => {
    if (ready && saved && saved.ownerId !== user?.uid) onNew();
  }, [saved, ready, user, onNew]);

  const showing = Boolean(buildId) && saved?.buildId === buildId;
  let state: "none" | "loading" | "loaded" | "signed-out" | "not-found" | "error";
  if (!buildId) state = "none";
  else if (showing) state = "loaded";
  else if (!ready) state = "loading";
  else if (!user) state = "signed-out";
  else if (failure?.buildId === buildId) state = failure.outcome;
  else state = "loading";

  useEffect(() => {
    if (!buildId || showing || !ready || !user) return;
    let cancelled = false;
    getMySavedBuild(buildId)
      .then((build) => {
        if (cancelled) return;
        if (!build) return setFailure({ buildId, outcome: "not-found" });
        if (!("kind" in build) || build.kind !== "amp" || build.itemId !== prismId) {
          router.replace(builderHref(build));
          return;
        }
        onLoad(
          {
            buildId: build.id,
            ownerId: build.ownerId,
            gameDataVersion: build.gameDataVersion,
            calculationVersion: build.calculationVersion,
          },
          build.name,
          build.configuration,
        );
      })
      .catch(() => !cancelled && setFailure({ buildId, outcome: "error" }));
    return () => {
      cancelled = true;
    };
  }, [buildId, showing, ready, user, prismId, router, onLoad]);

  const box = "rounded-lg border px-4 py-3 text-sm";
  if (state === "loading") {
    return (
      <p className={`${box} border-slate-800 text-slate-400`} role="status">
        Loading saved build…
      </p>
    );
  }
  if (state === "signed-out") {
    return (
      <p className={`${box} border-amber-400/40 text-amber-100`}>
        <Link
          href={`/sign-in?next=${encodeURIComponent(`/builder/amp/${prismId}?build=${buildId}`)}`}
          className="underline"
        >
          Sign in
        </Link>{" "}
        to open this saved build.
      </p>
    );
  }
  if (state === "not-found" || state === "error") {
    return (
      <p className={`${box} border-rose-500/40 text-rose-200`} role="alert">
        {state === "not-found"
          ? "This build doesn't exist or isn't yours. You're editing a new build instead."
          : "The saved build couldn't be loaded. Check your connection and reload."}{" "}
        <Link href="/builds" className="underline">
          My builds
        </Link>
      </p>
    );
  }
  const notes: string[] = [];
  if (saved && saved.gameDataVersion !== props.gameDataVersion) {
    notes.push(
      `Saved with data release ${saved.gameDataVersion}; it's shown with the current release ${props.gameDataVersion}. Saving updates it.`,
    );
  }
  if (saved && saved.calculationVersion !== AMP_CALCULATION_VERSION) {
    notes.push(
      `Saved with Amp rules ${saved.calculationVersion}; recalculated here with ${AMP_CALCULATION_VERSION}.`,
    );
  }
  if (notes.length === 0) return null;
  return (
    <div className={`${box} border-sky-400/40 text-sky-100`} role="note">
      {notes.map((n) => (
        <p key={n}>{n}</p>
      ))}
    </div>
  );
}
