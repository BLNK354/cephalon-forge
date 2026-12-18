"use client";

import { useId, useRef, useState } from "react";
import {
  WEAPON_ARCANE_PICKS,
  type MadeWeaponBuild,
  type WeaponScorePart,
} from "@cephalon-forge/build-engine";
import {
  RIVEN_MOD_ID,
  WEAPON_GOALS,
  type BuildConfiguration,
  type WeaponBuildGoal,
} from "@cephalon-forge/shared";
import { BuildRequest } from "@/components/builder/BuildRequest";
import { pct } from "@/components/builder/statText";
import { fieldClass } from "@/features/community/styles";
import { primedIds, type ReadRequest } from "@/services/buildRequest";
import { playerStatsText, useWeaponPlayerStats } from "@/services/playerStats";
import { rivenName } from "./RivenEditor";
import {
  useWeaponBuildMaker,
  useWeaponCatalog,
  useWeaponEditor,
  useWeaponEditorStore,
  useWeaponScores,
} from "./WeaponEditorContext";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const FORMA_CHOICES = [0, 1, 2, 3, 4, 5, 6, 8, 10];
const formaText = (n: number) => (n === 0 ? "No Forma" : `${n} Forma`);

const times = (n: number) => `${n >= 10 ? Math.round(n) : n.toFixed(1)}×`;

function amountText(part: WeaponScorePart, n: number) {
  if (part.kind === "times") return `${times(n)} the unmodded weapon`;
  if (part.kind === "chance") return pct(n);
  return `+${n.toFixed(1)} m`;
}

function PartRow({ part }: { part: WeaponScorePart }) {
  return (
    <li className="py-2 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-300">{part.label}</span>
        <span className="shrink-0 font-mono text-slate-100">
          {part.points}
          <span className="text-xs text-slate-400"> / {part.maxPoints}</span>
        </span>
      </div>
      <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-cyan-300"
          style={{ width: `${(part.points / part.maxPoints) * 100}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {amountText(part, part.amount)} now, all points at {amountText(part, part.target)}
        {part.kind === "chance" && ` (unmodded ${pct(part.floor)})`}
      </p>
    </li>
  );
}

function MadeBuildCard(props: {
  build: MadeWeaponBuild;
  number: number;
  goal: WeaponBuildGoal;
  onUse: () => void;
}) {
  const { build, number } = props;
  const { modById, arcaneById } = useWeaponCatalog();
  const weapon = useWeaponEditor((s) => s.weapon);
  const why = new Map(WEAPON_ARCANE_PICKS[weapon.slot][props.goal].map((p) => [p.id, p.why]));
  const added = new Set(build.added);
  const mods = build.configuration.slots.filter((s) => s.modId);
  const kept = mods.filter((s) => !added.has(s.modId!)).length;
  const name = (id: string) =>
    id === RIVEN_MOD_ID ? rivenName(weapon) : (modById.get(id)?.name ?? id);
  const { popular } = build;
  const goalLabel = WEAPON_GOALS[props.goal];
  const popularMods = build.added.filter((id) => popular[id]);
  const fromPlayers = build.addedArcanes.some((id) => popular[id]);
  return (
    <li className="py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-slate-100">Build {number}</span>
        <span className="shrink-0 font-mono text-slate-100">
          {build.score}
          <span className="text-xs text-slate-400"> / 100</span>
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {formaText(build.forma)} · leaves {build.capacityLeft} capacity
        {kept > 0 && ` · keeps ${kept} of your mods`}
      </p>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-300">
        {mods
          .filter((s) => added.has(s.modId!))
          .map((s) => (
            <li key={s.slotId}>{name(s.modId!)}</li>
          ))}
      </ul>
      {popularMods.length > 0 && (
        <p className="mt-1 text-xs text-slate-300">
          <span className="text-slate-400">Popular with players: </span>
          {popularMods
            .map((id) => `${name(id)} (in ${pct(popular[id]!)} of liked ${goalLabel} builds)`)
            .join(", ")}
        </p>
      )}
      {build.addedArcanes.length > 0 && (
        <div className="mt-1 text-xs">
          <p className="text-slate-400">
            {fromPlayers ? "Arcane:" : "Arcane, chosen by this site:"}
          </p>
          <ul className="text-slate-300">
            {build.addedArcanes.map((id) => (
              <li key={id}>
                {arcaneById.get(id)?.name ?? id}
                {popular[id] ? (
                  <span className="text-slate-400">
                    {" "}
                    · in {pct(popular[id])} of liked {goalLabel} builds
                  </span>
                ) : (
                  why.get(id) && <span className="text-slate-400"> · {why.get(id)}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        onClick={props.onUse}
        aria-label={`Use build ${number}`}
        className={`${buttonClass} mt-2 border-cyan-400/60 text-cyan-100 hover:border-cyan-300`}
      >
        Use this build
      </button>
    </li>
  );
}

/** Makes whole weapon builds for the chosen goal, within a Forma limit. */
function WeaponBuildMaker(props: { goal: WeaponBuildGoal; setGoal: (g: WeaponBuildGoal) => void }) {
  const { goal } = props;
  const make = useWeaponBuildMaker();
  const store = useWeaponEditorStore();
  const { mods } = useWeaponCatalog();
  const weaponId = useWeaponEditor((s) => s.weapon.id);
  const hasMods = useWeaponEditor((s) => s.configuration.slots.some((slot) => slot.modId));
  const catalyst = useWeaponEditor((s) => s.configuration.orokinReactor);
  const hasRiven = useWeaponEditor((s) => Boolean(s.configuration.riven));
  const [maxForma, setMaxForma] = useState(4);
  const [keepMods, setKeepMods] = useState(true);
  const [arcanes, setArcanes] = useState(true);
  const [usePlayers, setUsePlayers] = useState(true);
  const playerStats = useWeaponPlayerStats(weaponId);
  const goalStats = playerStats?.goals[goal];
  const [working, setWorking] = useState(false);
  const [made, setMade] = useState<{
    goal: WeaponBuildGoal;
    builds: MadeWeaponBuild[];
    notUsed: string[];
    fromRequest: boolean;
  } | null>(null);
  const [undo, setUndo] = useState<{ number: number; before: BuildConfiguration } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const formaId = useId();
  const current = made?.goal === goal ? made : null;
  const builds = current?.builds ?? null;

  function run(
    forGoal = goal,
    forma = maxForma,
    request?: { include: { id: string; name: string }[]; exclude: string[] },
  ) {
    setWorking(true);
    setUndo(null);
    // Let "Making builds…" show before the work blocks the page for a moment.
    setTimeout(() => {
      const include = request?.include ?? [];
      const builds = make(forGoal, {
        maxForma: forma,
        keepMods: keepMods && hasMods,
        exclude: new Set(request?.exclude ?? []),
        include: include.map((m) => m.id),
        arcanes,
        // Only counts that are ready are used; the engine checks too.
        players: usePlayers ? playerStats?.goals[forGoal] : undefined,
      });
      const used = new Set(builds.flatMap((b) => b.configuration.slots.map((s) => s.modId)));
      setMade({
        goal: forGoal,
        builds,
        notUsed: include.filter((m) => !used.has(m.id)).map((m) => m.name),
        fromRequest: Boolean(request),
      });
      setWorking(false);
    }, 0);
  }

  function applyRequest(request: ReadRequest) {
    const forGoal = request.weaponGoal ?? goal;
    const forma = request.maxForma ?? maxForma;
    props.setGoal(forGoal);
    if (FORMA_CHOICES.includes(forma)) setMaxForma(forma);
    run(forGoal, forma, {
      include: request.include,
      exclude: [...request.exclude.map((m) => m.id), ...(request.noPrimed ? primedIds(mods) : [])],
    });
  }

  function use(build: MadeWeaponBuild, number: number) {
    const before = store.getState().configuration;
    store.getState().applyConfiguration(build.configuration);
    setUndo({ number, before });
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="weapon-maker-heading" className="mt-4 border-t border-slate-800 pt-3">
      <h3
        id="weapon-maker-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Make a whole build
      </h3>
      <p className="mt-1 text-xs text-slate-400">
        Picks every mod for this goal at max rank
        {hasRiven && ", and uses your Riven if it helps"}. It can also fill an empty arcane slot.
        {!catalyst && " Turn on the Orokin Catalyst first for twice the capacity."}
      </p>
      {playerStats && (
        <p data-testid="player-stats" className="mt-1 text-xs text-slate-500">
          Player builds: {playerStatsText(goal, goalStats)}
        </p>
      )}
      <BuildRequest
        weaponId={weaponId}
        maxForma={maxForma}
        weaponGoal={goal}
        onUse={applyRequest}
      />
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={formaId} className="block text-xs text-slate-400">
            Most Forma
          </label>
          <select
            id={formaId}
            value={maxForma}
            onChange={(e) => setMaxForma(Number(e.target.value))}
            className={fieldClass}
          >
            {FORMA_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={arcanes}
            onChange={(e) => setArcanes(e.target.checked)}
            className="size-4 accent-cyan-400"
          />
          Add an arcane
        </label>
        {goalStats?.ready && (
          <label className="flex min-h-10 items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={usePlayers}
              onChange={(e) => setUsePlayers(e.target.checked)}
              className="size-4 accent-cyan-400"
            />
            Use what players use
          </label>
        )}
        {hasMods && (
          <label className="flex min-h-10 items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={keepMods}
              onChange={(e) => setKeepMods(e.target.checked)}
              className="size-4 accent-cyan-400"
            />
            Keep the mods I&apos;ve equipped
          </label>
        )}
        <button
          type="button"
          onClick={() => run()}
          disabled={working}
          className={`${buttonClass} border-cyan-400/60 text-cyan-100 hover:border-cyan-300 disabled:opacity-60`}
        >
          {working ? "Making builds…" : "Make builds"}
        </button>
      </div>
      <div role="status" className="mt-2 text-sm text-slate-300">
        {undo && (
          <p className="flex flex-wrap items-center justify-between gap-2">
            Your build now uses build {undo.number}.
            <button
              type="button"
              onClick={() => {
                store.getState().applyConfiguration(undo.before);
                setUndo(null);
              }}
              className={`${buttonClass} border-slate-700 text-slate-300 hover:border-slate-500`}
            >
              Undo
            </button>
          </p>
        )}
        {current?.fromRequest && builds && builds.length > 0 && (
          <p>Made from your typed request.</p>
        )}
        {current && current.notUsed.length > 0 && (
          <p>
            Left out, because {current.notUsed.length === 1 ? "it doesn't" : "they don't"} fit this
            weapon: {current.notUsed.join(", ")}.
          </p>
        )}
        {builds?.length === 0 && (
          <p>No build fits. Try allowing more Forma, or not keeping your mods.</p>
        )}
      </div>
      {builds && builds.length > 0 && (
        <>
          <ul className="divide-y divide-slate-800">
            {builds.map((b, i) => (
              <MadeBuildCard
                key={i}
                build={b}
                number={i + 1}
                goal={current!.goal}
                onUse={() => use(b, i + 1)}
              />
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Using a build replaces your mods and Forma, and fills the arcane slot shown.
          </p>
        </>
      )}
    </section>
  );
}

/** How well the weapon build fits a goal, where each point comes from, and the maker. */
export function WeaponScorePanel() {
  const scores = useWeaponScores();
  const [goal, setGoal] = useState<WeaponBuildGoal>("sustained");
  const selectId = useId();
  const current = scores?.scores.find((s) => s.goal === goal);
  if (!scores || !current) return null;
  const { uncounted } = scores;
  return (
    <section aria-labelledby="weapon-score-heading" className="hud p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="weapon-score-heading" className="hud-title">
          Goal score
        </h2>
        <p className="font-mono text-2xl text-slate-50">
          {current.score}
          <span className="text-sm text-slate-400"> / 100</span>
        </p>
      </div>
      <label htmlFor={selectId} className="mt-2 block text-xs text-slate-400">
        Goal
      </label>
      <select
        id={selectId}
        value={goal}
        onChange={(e) => setGoal(e.target.value as WeaponBuildGoal)}
        className={fieldClass}
      >
        {Object.entries(WEAPON_GOALS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      {!scores.valid && (
        <p className="mt-3 text-sm text-amber-200">
          This build has problems to fix, so it can&apos;t be used as it is.
        </p>
      )}
      <WeaponBuildMaker goal={goal} setGoal={setGoal} />
      <ul className="mt-2 divide-y divide-slate-800">
        {current.parts.map((p) => (
          <PartRow key={p.measure} part={p} />
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-300">
        Not in this score: {current.notSeen}.
        {uncounted > 0 &&
          ` ${uncounted} effect${uncounted === 1 ? "" : "s"} of this build's items ${uncounted === 1 ? "isn't" : "aren't"} counted either.`}
      </p>
      <details className="mt-2 text-xs text-slate-400">
        <summary className="cursor-pointer text-slate-300">How scores work</summary>
        <div className="mt-2 space-y-2">
          <p>
            A score is a guide, not a ranking. The points and targets are this site&apos;s own
            opinion of what suits each goal, not game data, and they&apos;re the same for every
            weapon of a kind.
          </p>
          <p>
            Each line compares this build with the same weapon unmodded, so a weapon never gets
            points for what it does by itself. Targets sit near what strong builds reach with an
            Orokin Catalyst.
            {scores.combo !== null &&
              ` Melee scores count a ${scores.combo}x combo, whatever the combo slider shows.`}
          </p>
        </div>
      </details>
    </section>
  );
}
