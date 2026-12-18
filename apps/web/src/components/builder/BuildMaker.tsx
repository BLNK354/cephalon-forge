"use client";

import { useId, useRef, useState } from "react";
import { ARCANE_PICKS, type MadeBuild, type ShardChoice } from "@cephalon-forge/build-engine";
import { BUILD_GOALS, type BuildConfiguration, type BuildGoal } from "@cephalon-forge/shared";
import { fieldClass } from "@/features/community/styles";
import { useBuildMaker, useEditor, useEditorCatalog, useEditorStore } from "./EditorContext";
import { primedIds, type ReadRequest } from "@/services/buildRequest";
import { BuildRequest } from "./BuildRequest";
import { useMissingMods } from "./missingMods";
import { playerStatsText, usePlayerStats } from "@/services/playerStats";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const FORMA_CHOICES = [0, 1, 2, 3, 4, 5, 6, 8, 10];
const formaText = (n: number) => (n === 0 ? "No Forma" : `${n} Forma`);
const SHARD_CHOICES: { value: ShardChoice; label: string }[] = [
  { value: "none", label: "None" },
  { value: "standard", label: "Archon Shards" },
  { value: "tauforged", label: "Tauforged too" },
];

const percent = (share: number) => `${Math.round(share * 100)}%`;

function MadeBuildCard(props: {
  build: MadeBuild;
  number: number;
  goal: BuildGoal;
  warframeName: string;
  onUse: () => void;
}) {
  const { build, number } = props;
  const { modById, arcaneById, shardById } = useEditorCatalog();
  const popular = build.popular;
  const popularMods = build.added.filter((id) => popular[id]);
  const playerShards = new Set(Object.keys(popular).filter((k) => k.includes("|")));
  // Same shard and effect together: "Crimson Archon Shard: +10% Ability Strength ×3".
  const shardCounts = new Map<string, number>();
  for (const s of build.addedShards) {
    const shard = shardById.get(s.shardId);
    const effect = shard?.effects.find((e) => e.id === s.effectId);
    const key = `${s.shardId}|${s.effectId}`;
    const text =
      `${shard?.name ?? s.shardId}: ${effect?.text ?? s.effectId}` +
      (playerShards.has(key) ? ` (players use ${popular[key]!.toFixed(1)} per build)` : "");
    shardCounts.set(text, (shardCounts.get(text) ?? 0) + 1);
  }
  const why = new Map(ARCANE_PICKS[props.goal].map((p) => [p.id, p.why]));
  const added = new Set(build.added);
  const mods = build.configuration.slots.filter((s) => s.modId);
  const kept = mods.filter((s) => !added.has(s.modId!)).length;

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
            <li key={s.slotId}>{modById.get(s.modId!)?.name ?? s.modId}</li>
          ))}
      </ul>
      {build.learned && (
        <p className="mt-1 text-xs text-slate-400">
          Steered by liked player builds for {props.warframeName}. The score is still this
          site&apos;s, so it can be lower than a build made without them.
        </p>
      )}
      {popularMods.length > 0 && (
        <p className="mt-1 text-xs text-slate-300">
          <span className="text-slate-400">Popular with players: </span>
          {popularMods
            .map(
              (id) =>
                `${modById.get(id)?.name ?? id} (in ${percent(popular[id]!)} of liked ${BUILD_GOALS[props.goal]} builds)`,
            )
            .join(", ")}
        </p>
      )}
      {shardCounts.size > 0 && (
        <ul aria-label="Archon Shards added" className="mt-1 text-xs text-slate-300">
          {[...shardCounts].map(([text, count]) => (
            <li key={text}>
              {text}
              {count > 1 && ` ×${count}`}
            </li>
          ))}
        </ul>
      )}
      {build.addedArcanes.length > 0 && (
        <div className="mt-1 text-xs">
          <p className="text-slate-400">
            {build.addedArcanes.some((id) => popular[id])
              ? "Arcanes (not in the score):"
              : "Arcanes, chosen by this site (not in the score):"}
          </p>
          <ul className="text-slate-300">
            {build.addedArcanes.map((id) => (
              <li key={id}>
                {arcaneById.get(id)?.name ?? id}
                {popular[id] ? (
                  <span className="text-slate-400">
                    {" "}
                    · in {percent(popular[id])} of liked {BUILD_GOALS[props.goal]} builds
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

/** Makes whole builds for the chosen goal, within a Forma limit. */
export function BuildMaker({
  goal,
  setGoal,
}: {
  goal: BuildGoal;
  setGoal: (goal: BuildGoal) => void;
}) {
  const make = useBuildMaker();
  const store = useEditorStore();
  const { modById } = useEditorCatalog();
  const missing = useMissingMods();
  const hasMods = useEditor((s) => s.configuration.slots.some((slot) => slot.modId));
  const [maxForma, setMaxForma] = useState(4);
  const [keepMods, setKeepMods] = useState(true);
  const [shards, setShards] = useState<ShardChoice>("none");
  const [arcanes, setArcanes] = useState(true);
  const [usePlayers, setUsePlayers] = useState(true);
  const [made, setMade] = useState<{
    goal: BuildGoal;
    builds: MadeBuild[];
    /** Mods the typed request asked for that no build could use. */
    notUsed: string[];
    fromRequest: boolean;
  } | null>(null);
  const warframeId = useEditor((s) => s.warframe.id);
  // While remixing, typed requests go to the remix panel, so there's one box on the page.
  const remixing = useEditor((s) => Boolean(s.remix));
  const warframeName = useEditor((s) => s.warframe.name);
  const playerStats = usePlayerStats(warframeId);
  const goalStats = playerStats?.goals[goal];
  const [working, setWorking] = useState(false);
  const [undo, setUndo] = useState<{ number: number; before: BuildConfiguration } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const formaId = useId();
  const shardsId = useId();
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
      const includeIds = include.map((m) => m.id);
      const builds = make(forGoal, {
        maxForma: forma,
        keepMods: keepMods && hasMods,
        exclude: new Set([...missing, ...(request?.exclude ?? [])]),
        include: includeIds,
        shards,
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
    const forGoal = request.goal ?? "general";
    const forma = request.maxForma ?? maxForma;
    setGoal(forGoal);
    if (FORMA_CHOICES.includes(forma)) setMaxForma(forma);
    run(forGoal, forma, {
      include: request.include,
      exclude: [
        ...request.exclude.map((m) => m.id),
        ...(request.noPrimed ? primedIds(modById.values()) : []),
      ],
    });
  }

  function use(build: MadeBuild, number: number) {
    const before = store.getState().configuration;
    store.getState().applyConfiguration(build.configuration);
    setUndo({ number, before });
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="maker-heading" className="mt-4 border-t border-slate-800 pt-3">
      <h3
        id="maker-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Make a whole build
      </h3>
      <p className="mt-1 text-xs text-slate-400">
        Picks every mod for this goal at max rank. It can also fill empty arcane and shard slots;
        ones you&apos;ve filled stay.
      </p>
      {playerStats && (
        <p data-testid="player-stats" className="mt-1 text-xs text-slate-500">
          Player builds: {playerStatsText(goal, goalStats)}
        </p>
      )}
      {remixing ? (
        <p className="mt-2 text-xs text-slate-400">
          While remixing, describe what you want in the remix panel above.
        </p>
      ) : (
        <BuildRequest warframeId={warframeId} maxForma={maxForma} onUse={applyRequest} />
      )}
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
        <div>
          <label htmlFor={shardsId} className="block text-xs text-slate-400">
            Add shards
          </label>
          <select
            id={shardsId}
            value={shards}
            onChange={(e) => setShards(e.target.value as ShardChoice)}
            className={fieldClass}
          >
            {SHARD_CHOICES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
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
          Add arcanes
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
            Warframe: {current.notUsed.join(", ")}.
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
                warframeName={warframeName}
                onUse={() => use(b, i + 1)}
              />
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Using a build replaces your mods and Forma, and fills the arcane and shard slots shown.
            Mods you marked as missing are left out.
            {builds.length === 1 &&
              builds[0]!.forma > 0 &&
              " With fewer Forma, it would score lower."}
          </p>
        </>
      )}
    </section>
  );
}
