"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  RAILJACK_CALCULATION_VERSION,
  calculateRailjackBuild,
  componentDefaults,
  createRailjackConfiguration,
  plexusModFits,
  type PlexusSlotResult,
  type RailjackArmamentResult,
  type RailjackCatalog,
  type RailjackResult,
} from "@cephalon-forge/build-engine";
import {
  RAILJACK_COMPONENT_KINDS,
  RAILJACK_COMPONENT_STATS,
  type BuildConfiguration,
  type PlexusMod,
  type Railjack,
  type RailjackArmament,
  type RailjackComponent,
  type RailjackComponentKind,
  type RailjackSetup,
} from "@cephalon-forge/shared";
import { GameArt } from "@/components/game/GameArt";
import { IssuesPanel } from "@/components/builder/StatusPanels";
import { polarityLabel } from "@/components/builder/labels";
import { useAuth } from "@/features/authentication/AuthProvider";
import { builderHref } from "@/features/saved-builds/builderHref";
import {
  buildErrorMessage,
  createRailjackBuild,
  deleteBuild,
  getMySavedBuild,
  updateRailjackBuild,
} from "@/services/builds";

interface Props {
  railjack: Railjack;
  mods: PlexusMod[];
  components: RailjackComponent[];
  armaments: RailjackArmament[];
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

/** A select without a width, for rows of several. */
const field =
  "mt-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60";
const select = `${field} w-full`;
const input =
  "mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 tabular-nums focus:border-cyan-400 focus:outline-none";
const button =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60";

const KIND_LABEL: Record<RailjackComponentKind, string> = {
  shieldArray: "Shield Array",
  engines: "Engines",
  plating: "Plating",
  reactor: "Reactor",
};

/** How each component stat is shown and typed: percent stats are stored as fractions. */
const STAT_UI: Record<string, { label: string; percent: boolean; unit?: string }> = {
  shieldCapacity: { label: "Shield capacity", percent: false },
  shieldRecharge: { label: "Shield recharge", percent: true, unit: "% a second" },
  shieldRechargeDelayReduction: { label: "Recharge delay reduction", percent: false, unit: "s" },
  engineSpeed: { label: "Speed", percent: false },
  engineBoost: { label: "Boost", percent: false },
  hull: { label: "Hull", percent: false },
  armor: { label: "Armor", percent: false },
  abilityStrength: { label: "Ability strength", percent: true, unit: "%" },
  abilityDuration: { label: "Ability duration", percent: true, unit: "%" },
  abilityRange: { label: "Ability range", percent: true, unit: "%" },
};

const ARMAMENT_SLOTS: { role: keyof RailjackSetup["armaments"]; label: string; slot: string }[] = [
  { role: "pilot", label: "Pilot turret", slot: "turret" },
  { role: "gunner", label: "Side turrets (both)", slot: "turret" },
  { role: "ordnance", label: "Ordnance", slot: "ordnance" },
];

/** Plexus mods only come in these three polarities, so Forma for any other would never help. */
const POLARITIES = ["madurai", "vazarin", "naramon"];

export function RailjackEditor(props: Props) {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-6xl px-6 py-10 text-slate-400">Loading builder…</div>}
    >
      <Editor {...props} />
    </Suspense>
  );
}

function Editor({ railjack, mods, components, armaments, gameDataVersion }: Props) {
  const catalog: RailjackCatalog = useMemo(
    () => ({
      railjacks: new Map([[railjack.id, railjack]]),
      mods: new Map(mods.map((m) => [m.id, m])),
      components: new Map(components.map((c) => [c.id, c])),
      armaments: new Map(armaments.map((a) => [a.id, a])),
    }),
    [railjack, mods, components, armaments],
  );
  const fresh = useCallback(
    () => createRailjackConfiguration(railjack, catalog),
    [railjack, catalog],
  );
  const [configuration, setConfiguration] = useState<BuildConfiguration>(fresh);
  const [name, setName] = useState("Railjack build");
  const [saved, setSaved] = useState<Saved | null>(null);
  const [dirty, setDirty] = useState(false);
  const result = useMemo(
    () => calculateRailjackBuild({ railjackId: railjack.id, configuration }, catalog),
    [railjack.id, configuration, catalog],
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
    setName("Railjack build");
    setDirty(false);
  }, [fresh]);

  const change = (next: BuildConfiguration) => {
    setConfiguration(next);
    setDirty(true);
  };
  const setup = configuration.railjack ?? fresh().railjack!;
  const setSetup = (next: RailjackSetup) => change({ ...configuration, railjack: next });
  const setSlot = (
    slotId: string,
    patch: { modId?: string | null; rank?: number; polarity?: string | null },
  ) =>
    change({
      ...configuration,
      slots: configuration.slots.map((s) => {
        if (s.slotId !== slotId) return s;
        const next = { ...s };
        if (patch.modId !== undefined) next.modId = patch.modId;
        if (patch.rank !== undefined) next.rank = patch.rank;
        if (patch.polarity !== undefined) {
          if (patch.polarity === null) delete next.polarityOverride;
          else next.polarityOverride = patch.polarity;
        }
        return next;
      }),
    });

  const slotsOf = (group: PlexusSlotResult["group"]) =>
    result.slots.filter((s) => s.group === group);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex items-end gap-4">
          <GameArt folder="railjacks" id={railjack.id} eager className="h-20 w-32 object-contain" />
          <div>
            <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
              <Link href="/builder" className="hover:text-cyan-300">
                Builder
              </Link>{" "}
              / <span className="text-slate-300">Railjack</span>
            </nav>
            <h1 className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
              Railjack
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-400">{railjack.description}</p>
          </div>
        </div>
        <SaveControls
          railjack={railjack}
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
        railjackId={railjack.id}
        saved={saved}
        gameDataVersion={gameDataVersion}
        onLoad={onLoad}
        onNew={onNew}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section aria-labelledby="plexus-heading" className="hud space-y-4 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="plexus-heading" className="hud-title">
                Plexus: integrated mods
              </h2>
              <p className="text-sm text-slate-300 tabular-nums">
                Capacity{" "}
                <span
                  className={result.capacity.remaining < 0 ? "text-rose-300" : "text-slate-100"}
                >
                  {result.capacity.used} / {result.capacity.total}
                </span>
                {result.forma.total > 0 && (
                  <span className="text-slate-400"> · {result.forma.total} Forma</span>
                )}
              </p>
            </div>
            <p className="text-xs text-slate-400">
              Rank 30 with its Orokin Reactor. The Plexus comes with Vazarin, Madurai and Naramon
              polarities; the game doesn&apos;t say on which slots, so they&apos;re on the first
              three here.
            </p>
            {[...slotsOf("integrated"), ...slotsOf("aura")].map((slot) => (
              <PlexusSlot
                key={slot.slotId}
                slot={slot}
                mods={mods}
                withPolarity
                onChange={(patch) => setSlot(slot.slotId, patch)}
              />
            ))}
          </section>

          {(["battle", "tactical"] as const).map((group) => (
            <section key={group} aria-labelledby={`${group}-heading`} className="hud space-y-4 p-4">
              <h2 id={`${group}-heading`} className="hud-title">
                {group === "battle" ? "Battle mods" : "Tactical mods"}
              </h2>
              <p className="text-xs text-slate-400">
                {group === "battle"
                  ? "Abilities the pilot uses. They take no capacity; the Reactor sets their strength, duration and range."
                  : "Abilities the crew calls from the Tactical Menu. They take no capacity."}
              </p>
              {slotsOf(group).map((slot) => (
                <PlexusSlot
                  key={slot.slotId}
                  slot={slot}
                  mods={mods}
                  withPolarity={false}
                  onChange={(patch) => setSlot(slot.slotId, patch)}
                />
              ))}
            </section>
          ))}
        </div>

        <div className="space-y-6">
          <section aria-labelledby="components-heading" className="hud space-y-4 p-4">
            <h2 id="components-heading" className="hud-title">
              Components
            </h2>
            <p className="text-xs text-slate-400">
              Sigma parts have fixed stats. Lavan, Vidar and Zetki parts roll their stats in a
              range: type in your own part&apos;s numbers.
            </p>
            {RAILJACK_COMPONENT_KINDS.map((kind) => (
              <ComponentEditor
                key={kind}
                kind={kind}
                choice={setup.components[kind]}
                options={components.filter((c) => c.kind === kind)}
                catalog={catalog}
                onChange={(choice) =>
                  setSetup({ ...setup, components: { ...setup.components, [kind]: choice } })
                }
              />
            ))}
          </section>

          <section aria-labelledby="armaments-heading" className="hud space-y-3 p-4">
            <h2 id="armaments-heading" className="hud-title">
              Armaments
            </h2>
            {ARMAMENT_SLOTS.map(({ role, label, slot }) => (
              <div key={role}>
                <label
                  htmlFor={`armament-${role}`}
                  className="block text-xs font-medium text-slate-400"
                >
                  {label}
                </label>
                <select
                  id={`armament-${role}`}
                  value={setup.armaments[role] ?? ""}
                  onChange={(e) =>
                    setSetup({
                      ...setup,
                      armaments: { ...setup.armaments, [role]: e.target.value || null },
                    })
                  }
                  className={select}
                >
                  <option value="">None chosen</option>
                  {armaments
                    .filter((a) => a.slot === slot)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
            ))}
            <p className="text-xs text-slate-400">
              Every Railjack also has the Tunguska Cannon, its forward artillery.
            </p>
          </section>

          <StatsPanel result={result} />
          {result.armaments.map((a) => (
            <ArmamentPanel key={a.role} armament={a} />
          ))}
          <section aria-labelledby="maker-heading" className="hud space-y-2 p-4">
            <h2 id="maker-heading" className="hud-title">
              No build maker
            </h2>
            <p className="text-sm text-slate-300">
              Railjack builds aren&apos;t made for you. Most Plexus mods only work under a condition
              (while shields are up, per kill, against one faction), and every house component rolls
              its own stats, so a score would say more about our guesses than about your Railjack.
            </p>
          </section>
          <IssuesPanel result={result} />
        </div>
      </div>
    </div>
  );
}

function PlexusSlot(props: {
  slot: PlexusSlotResult;
  mods: PlexusMod[];
  withPolarity: boolean;
  onChange: (patch: { modId?: string | null; rank?: number; polarity?: string | null }) => void;
}) {
  const { slot, mods, withPolarity, onChange } = props;
  const options = mods.filter((m) => plexusModFits(m, slot));
  const id = `plexus-${slot.slotId}`;
  return (
    <div className="flex items-start gap-3">
      {slot.mod ? (
        <GameArt
          folder="plexus-mods"
          id={slot.mod.id}
          className="h-12 w-12 flex-none object-contain"
        />
      ) : (
        <span className="h-12 w-12 flex-none" />
      )}
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-xs font-medium text-slate-400">
          {slot.label}
          {slot.mod && slot.group !== "battle" && slot.group !== "tactical" && (
            <span className="text-slate-500">
              {" "}
              · {slot.drain < 0 ? `adds ${-slot.drain}` : `uses ${slot.drain}`} capacity
            </span>
          )}
        </label>
        <div className="flex flex-wrap gap-2">
          <select
            id={id}
            value={slot.mod?.id ?? ""}
            onChange={(e) => {
              const mod = mods.find((m) => m.id === e.target.value);
              onChange({ modId: mod?.id ?? null, rank: mod?.maxRank ?? 0 });
            }}
            className={`${field} min-w-40 flex-1`}
          >
            <option value="">Empty</option>
            {options.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {slot.mod && (
            <select
              aria-label={`${slot.mod.name} rank`}
              value={slot.rank}
              onChange={(e) => onChange({ rank: Number(e.target.value) })}
              className={`${field} w-24 flex-none`}
            >
              {Array.from({ length: slot.mod.maxRank + 1 }, (_, r) => (
                <option key={r} value={r}>
                  Rank {r}
                </option>
              ))}
            </select>
          )}
          {withPolarity && (
            <select
              aria-label={`Polarity of ${slot.label}`}
              value={slot.polarity === slot.defaultPolarity ? "" : (slot.polarity ?? "")}
              onChange={(e) => onChange({ polarity: e.target.value || null })}
              className={`${field} w-36 flex-none`}
            >
              <option value="">{polarityLabel(slot.defaultPolarity)}</option>
              {POLARITIES.filter((p) => p !== slot.defaultPolarity).map((p) => (
                <option key={p} value={p}>
                  {polarityLabel(p)} (Forma)
                </option>
              ))}
            </select>
          )}
        </div>
        {slot.lines.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-xs">
            {slot.lines.map((l, i) => (
              <li key={i} className="text-slate-400">
                {l.text}{" "}
                {slot.group !== "battle" && slot.group !== "tactical" && (
                  <span className={l.counted ? "text-emerald-300" : "text-slate-500"}>
                    {l.counted ? "(counted)" : "(not in the numbers)"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ComponentEditor(props: {
  kind: RailjackComponentKind;
  choice: RailjackSetup["components"][RailjackComponentKind];
  options: RailjackComponent[];
  catalog: RailjackCatalog;
  onChange: (choice: RailjackSetup["components"][RailjackComponentKind]) => void;
}) {
  const { kind, choice, options, catalog, onChange } = props;
  const component = catalog.components.get(choice.componentId);
  const stats = RAILJACK_COMPONENT_STATS[kind];
  const id = `component-${kind}`;
  return (
    <div className="space-y-2 border-t border-slate-800 pt-3 first-of-type:border-t-0 first-of-type:pt-0">
      <label htmlFor={id} className="block text-xs font-medium text-slate-400">
        {KIND_LABEL[kind]}
      </label>
      <select
        id={id}
        value={choice.componentId}
        onChange={(e) => {
          const next = catalog.components.get(e.target.value);
          if (next) onChange({ componentId: next.id, values: componentDefaults(next) });
        }}
        className={select}
      >
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {component && (
        <div className="grid gap-2 sm:grid-cols-3">
          {stats.map((stat, i) => {
            const ui = STAT_UI[stat]!;
            const range = component.stats[stat] ?? { min: 0, max: 0 };
            const scale = ui.percent ? 100 : 1;
            const fixed = range.min === range.max;
            const value = choice.values[i] ?? range.min;
            const show = (v: number) => decimal.format(v * scale);
            return (
              <label key={stat} className="block text-xs text-slate-400">
                {ui.label}
                {ui.unit && ` (${ui.unit})`}
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={range.min * scale}
                  max={range.max * scale}
                  disabled={fixed}
                  value={Number((value * scale).toFixed(2))}
                  onChange={(e) => {
                    const typed = Number(e.target.value);
                    if (!Number.isFinite(typed) || typed < 0) return;
                    const values = stats.map((_, j) => choice.values[j] ?? 0);
                    values[i] = typed / scale;
                    onChange({ componentId: choice.componentId, values });
                  }}
                  className={`${input} disabled:opacity-60`}
                />
                <span className="text-slate-500">
                  {fixed ? "fixed" : `${show(range.min)} to ${show(range.max)}`}
                </span>
              </label>
            );
          })}
        </div>
      )}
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

function StatsPanel({ result }: { result: RailjackResult }) {
  const s = result.stats;
  return (
    <section aria-labelledby="railjack-stats-heading" className="hud p-4">
      <h2 id="railjack-stats-heading" className="hud-title">
        Stats
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <Stat label="Hull" value={number.format(s.hull)} />
        <Stat label="Armor" value={number.format(s.armor)} />
        <Stat label="Effective hull" value={number.format(s.effectiveHull)} />
        <Stat label="Shields" value={number.format(s.shields)} />
        <Stat label="Shield recharge" value={`${number.format(s.shieldRecharge)}/s`} />
        <Stat label="Recharge delay" value={`${decimal.format(s.shieldRechargeDelay)} s`} />
        <Stat label="Speed" value={`${decimal.format(s.speed)} m/s`} />
        <Stat label="Boost" value={`×${decimal.format(s.boostMultiplier)}`} />
        <Stat label="Boost speed" value={`${decimal.format(s.boostSpeed)} m/s`} />
        <Stat label="Ability strength" value={percent(s.abilityStrength)} />
        <Stat label="Ability duration" value={percent(s.abilityDuration)} />
        <Stat label="Ability range" value={percent(s.abilityRange)} />
        <Stat label="Forge capacity" value={number.format(s.forgeCapacity)} />
      </dl>
      <p className="mt-3 text-xs text-slate-400">
        Effective hull is hull × (1 + armor ÷ 300), without shields. Intrinsics and house traits
        aren&apos;t counted.
      </p>
    </section>
  );
}

const ROLE_LABEL: Record<RailjackArmamentResult["role"], string> = {
  pilot: "Pilot turret",
  gunner: "Side turrets",
  ordnance: "Ordnance",
  artillery: "Forward artillery",
};

function ArmamentPanel({ armament: a }: { armament: RailjackArmamentResult }) {
  const id = `armament-${a.role}-heading`;
  return (
    <section aria-labelledby={id} className="hud p-4">
      <div className="flex items-center gap-3">
        <GameArt
          folder="railjack-armaments"
          id={a.armament.id}
          className="h-10 w-10 flex-none object-contain"
        />
        <h2 id={id} className="hud-title">
          {ROLE_LABEL[a.role]}: {a.armament.name}
        </h2>
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {a.armament.trigger} ·{" "}
        {a.armament.chargeTime
          ? `${decimal.format(a.armament.chargeTime)} s charge`
          : `${decimal.format(a.shotsPerSecond)} shots a second`}
        {a.multishot > 1 && ` · ${decimal.format(a.multishot)} projectiles`}
        {a.ammo !== null && ` · ${a.ammo} ${a.role === "artillery" ? "Dome Charges" : "munitions"}`}
        {a.reloadTime !== null && ` · ${decimal.format(a.reloadTime)} s reload`}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <Stat
          label="Damage per hit"
          value={Object.entries(a.damage)
            .map(([type, v]) => `${number.format(v ?? 0)} ${type}`)
            .join(", ")}
        />
        <Stat
          label="Crit"
          value={`${percent(a.criticalChance)} ×${decimal.format(a.criticalMultiplier)}`}
        />
        <Stat label="Status" value={percent(a.statusChance)} />
        <Stat label="Average shot, with crits" value={number.format(a.averageShot)} />
        {a.dps !== null && <Stat label="Per second, before heat" value={number.format(a.dps)} />}
      </dl>
    </section>
  );
}

type Status =
  | { kind: "idle" }
  | { kind: "busy"; label: string }
  | { kind: "done"; text: string }
  | { kind: "error"; text: string };

function SaveControls(props: {
  railjack: Railjack;
  name: string;
  setName: (n: string) => void;
  configuration: BuildConfiguration;
  result: RailjackResult;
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
      kind: "railjack" as const,
      itemId: props.railjack.id,
      gameDataVersion: props.gameDataVersion,
      configuration: props.configuration,
    };
    setStatus({ kind: "busy", label: "Saving…" });
    try {
      let buildId: string;
      if (saved && !asCopy) {
        await updateRailjackBuild(saved.buildId, request, result);
        buildId = saved.buildId;
      } else {
        buildId = await createRailjackBuild(user.uid, request, result);
      }
      props.onSaved(
        {
          buildId,
          ownerId: user.uid,
          gameDataVersion: props.gameDataVersion,
          calculationVersion: RAILJACK_CALCULATION_VERSION,
        },
        asCopy ? request.name : undefined,
      );
      setStatus({
        kind: "done",
        text: result.valid ? "Saved." : "Saved as a draft. It still has problems to fix.",
      });
      if (!saved || asCopy)
        router.replace(`/builder/railjack/${props.railjack.id}?build=${buildId}`, {
          scroll: false,
        });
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
    </div>
  );
}

/** Opens the saved build named in `?build=`, like the other builders. */
function BuildLoader(props: {
  railjackId: string;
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
  const { saved, onLoad, onNew, railjackId } = props;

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
        if (!("kind" in build) || build.kind !== "railjack" || build.itemId !== railjackId) {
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
  }, [buildId, showing, ready, user, railjackId, router, onLoad]);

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
          href={`/sign-in?next=${encodeURIComponent(`/builder/railjack/${railjackId}?build=${buildId}`)}`}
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
  if (saved && saved.calculationVersion !== RAILJACK_CALCULATION_VERSION) {
    notes.push(
      `Saved with Railjack rules ${saved.calculationVersion}; recalculated here with ${RAILJACK_CALCULATION_VERSION}.`,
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
