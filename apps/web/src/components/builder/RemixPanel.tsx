"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  REMIX_KINDS,
  type RemixChange,
  type RemixedBuild,
  type RemovedReason,
} from "@cephalon-forge/build-engine";
import { BUILD_GOALS, type BuildConfiguration, type BuildGoal } from "@cephalon-forge/shared";
import { fieldClass } from "@/features/community/styles";
import {
  useEditor,
  useEditorCatalog,
  useEditorStore,
  useRemixer,
  useRemixOriginalForma,
} from "./EditorContext";
import { markMissing, unmarkMissing, useMissingMods } from "./missingMods";
import { primedIds, type ReadRequest } from "@/services/buildRequest";
import { BuildRequest } from "./BuildRequest";

const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const FORMA_CHOICES = [0, 1, 2, 3, 4, 5, 6, 8, 10];

const REASONS: Record<RemovedReason, (goal: string) => string> = {
  missing: () => "you don't have it",
  forma: () => "it didn't fit in the Forma limit",
  capacity: () => "the original was over capacity",
  goal: (goal) => `something else adds more to ${goal}`,
};

const points = (n: number) => (n > 0 ? `adds ${n} point${n === 1 ? "" : "s"}` : null);

/** One line per change: "Primed Flow → Flow: you don't have it. Flow adds 10 points." */
function changeLines(
  changes: RemixChange[],
  goal: string,
  name: (id: string) => string,
  /** Left out by a typed request rather than marked as missing. */
  askedOut: ReadonlySet<string>,
): string[] {
  const added = new Map(
    changes.flatMap((c) => (c.kind === "added" ? [[c.modId, c] as const] : [])),
  );
  const lines: string[] = [];
  for (const c of changes) {
    if (c.kind === "removed") {
      const reason =
        c.reason === "missing" && askedOut.has(c.modId)
          ? "you asked to leave it out"
          : REASONS[c.reason](goal);
      const by = c.by ? added.get(c.by) : undefined;
      const gain = by && points(by.points);
      lines.push(
        by
          ? `${name(c.modId)} → ${name(by.modId)}: ${reason}.${gain ? ` ${name(by.modId)} ${gain}.` : ""}`
          : `Took out ${name(c.modId)}: ${reason}.`,
      );
    } else if (!c.replaces) {
      const gain = points(c.points);
      lines.push(
        gain ? `Added ${name(c.modId)}: ${gain}.` : `Added ${name(c.modId)} to an empty slot.`,
      );
    }
  }
  return lines;
}

function Numbers({ remix }: { remix: RemixedBuild }) {
  const { before, after } = remix;
  const row = (label: string, a: number, b: number) => (
    <div className="flex gap-1">
      <dt className="text-slate-400">{label}</dt>
      <dd className="font-mono text-slate-100">{a === b ? a : `${a} → ${b}`}</dd>
    </div>
  );
  return (
    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
      {row("Score", before.score, after.score)}
      {row("Forma", before.forma, after.forma)}
      {row("Max level", before.level, after.level)}
      {row("Capacity left", before.capacityLeft, after.capacityLeft)}
    </dl>
  );
}

function RemixCard(props: {
  remix: RemixedBuild;
  goal: BuildGoal;
  askedOut: ReadonlySet<string>;
  onUse: () => void;
}) {
  const { remix } = props;
  const { modById } = useEditorCatalog();
  const name = (id: string) => modById.get(id)?.name ?? id;
  const title = REMIX_KINDS[remix.remixKind];
  const lines = changeLines(remix.changes, BUILD_GOALS[props.goal], name, props.askedOut);
  return (
    <li className="py-3 text-sm">
      <p className="font-medium text-slate-100">{title}</p>
      <Numbers remix={remix} />
      {lines.length > 0 ? (
        <ul aria-label={`Changes: ${title}`} className="mt-1 space-y-0.5 text-xs text-slate-300">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-slate-300">No mod changes.</p>
      )}
      <button
        type="button"
        onClick={props.onUse}
        aria-label={`Use remix: ${title}`}
        className={`${buttonClass} mt-2 border-violet-400/60 text-violet-100 hover:border-violet-300`}
      >
        Use this remix
      </button>
    </li>
  );
}

/**
 * Remixes the shared build this one came from, for the chosen goal, Forma limit and missing
 * mods. Shown only while remixing. Using a remix only changes the editor; saving is separate.
 */
export function RemixPanel({
  goal,
  setGoal,
}: {
  goal: BuildGoal;
  setGoal: (goal: BuildGoal) => void;
}) {
  const remix = useEditor((s) => s.remix);
  const store = useEditorStore();
  const run = useRemixer();
  const missing = useMissingMods();
  const originalForma = useRemixOriginalForma();
  const { modById } = useEditorCatalog();
  // Each kept with the remix it belongs to, so opening another remix starts afresh.
  const [maxForma, setMaxForma] = useState<{ remixId: string; value: number } | null>(null);
  const [made, setMade] = useState<{
    key: string;
    goal: BuildGoal;
    remixes: RemixedBuild[];
    /** Mods a typed request asked for that no remix could use. */
    notUsed: string[];
    fromRequest: boolean;
    /** Mods the typed request left out that aren't on the missing list. */
    askedOut: ReadonlySet<string>;
  } | null>(null);
  const [working, setWorking] = useState(false);
  const [undo, setUndo] = useState<{
    remixId: string;
    title: string;
    before: BuildConfiguration;
  } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const formaId = useId();

  // Start from the original's goal once, when a remix opens.
  const remixId = remix?.buildId;
  const remixGoal = remix?.goal;
  useEffect(() => {
    if (remixGoal) setGoal(remixGoal);
  }, [remixId, remixGoal, setGoal]);

  if (!remix) return null;
  const forma = (maxForma?.remixId === remix.buildId ? maxForma.value : null) ?? originalForma ?? 0;
  const undone = undo?.remixId === remix.buildId ? undo : null;
  const formaChoices = [...new Set([...FORMA_CHOICES, originalForma ?? 0, forma])].sort(
    (a, b) => a - b,
  );
  const originalMods = [
    ...new Set(remix.configuration.slots.flatMap((s) => (s.modId ? [s.modId] : []))),
  ];
  const keyFor = (g: BuildGoal, f: number) =>
    `${remix.buildId}|${g}|${f}|${[...missing].sort().join(",")}`;
  const current = made?.key === keyFor(goal, forma) ? made : null;

  function make(
    forGoal = goal,
    forForma = forma,
    request?: { include: { id: string; name: string }[]; exclude: string[] },
  ) {
    setWorking(true);
    setUndo(null);
    // Let "Remixing…" show before the work blocks the page for a moment.
    setTimeout(() => {
      const include = request?.include ?? [];
      const remixes = run(forGoal, {
        maxForma: forForma,
        exclude: new Set([...missing, ...(request?.exclude ?? [])]),
        include: include.map((m) => m.id),
      });
      const used = new Set(remixes.flatMap((r) => r.configuration.slots.map((s) => s.modId)));
      setMade({
        key: keyFor(forGoal, forForma),
        goal: forGoal,
        remixes,
        notUsed: include.filter((m) => !used.has(m.id)).map((m) => m.name),
        fromRequest: Boolean(request),
        askedOut: new Set((request?.exclude ?? []).filter((id) => !missing.has(id))),
      });
      setWorking(false);
    }, 0);
  }

  // The typed request's goal and Forma become the panel's; its mods apply to this remix only.
  function applyRequest(request: ReadRequest) {
    const forGoal = request.goal ?? goal;
    const forForma = request.maxForma ?? forma;
    setGoal(forGoal);
    setMaxForma({ remixId: remix!.buildId, value: forForma });
    make(forGoal, forForma, {
      include: request.include,
      exclude: [
        ...request.exclude.map((m) => m.id),
        ...(request.noPrimed ? primedIds(modById.values()) : []),
      ],
    });
  }

  function use(r: RemixedBuild) {
    const before = store.getState().configuration;
    store.getState().applyConfiguration(r.configuration);
    setUndo({ remixId: remix!.buildId, title: REMIX_KINDS[r.remixKind], before });
    heading.current?.focus({ preventScroll: true });
  }

  const remixes = current?.remixes ?? null;
  const unchanged = remixes?.length === 1 && remixes[0]!.changes.length === 0;

  return (
    <section
      aria-labelledby="remix-heading"
      className="mt-4 rounded-lg border border-violet-400/30 p-3"
    >
      <h3
        id="remix-heading"
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium text-slate-100 outline-none"
      >
        Remix {remix.name}
      </h3>
      <p className="mt-1 text-xs text-slate-400">
        Keeps as much of the original as it can, and changes only what your limits need or what
        clearly helps the goal. Its arcanes, shards and Reactor stay as they are.
      </p>
      <BuildRequest
        warframeId={store.getState().warframe.id}
        maxForma={forma}
        goal={goal}
        onUse={applyRequest}
        useLabel="Remix with these"
      />
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={formaId} className="block text-xs text-slate-400">
            Most Forma
          </label>
          <select
            id={formaId}
            value={forma}
            onChange={(e) => setMaxForma({ remixId: remix.buildId, value: Number(e.target.value) })}
            className={fieldClass}
          >
            {formaChoices.map((n) => (
              <option key={n} value={n}>
                {n}
                {n === originalForma ? " (the original's)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
      {originalMods.length > 0 && (
        <fieldset className="mt-2">
          <legend className="text-xs text-slate-400">Mods you don&apos;t have</legend>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {originalMods.map((id) => (
              <label key={id} className="flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={missing.has(id)}
                  onChange={(e) => (e.target.checked ? markMissing(id) : unmarkMissing(id))}
                  className="size-4 accent-violet-400"
                />
                {modById.get(id)?.name ?? id}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <button
        type="button"
        onClick={() => make()}
        disabled={working}
        className={`${buttonClass} mt-2 border-violet-400/60 text-violet-100 hover:border-violet-300 disabled:opacity-60`}
      >
        {working ? "Remixing…" : `Remix for ${BUILD_GOALS[goal]}`}
      </button>
      <div role="status" className="mt-2 text-sm text-slate-300">
        {undone && (
          <p className="flex flex-wrap items-center justify-between gap-2">
            Your build now uses the remix &quot;{undone.title}&quot;.
            <button
              type="button"
              onClick={() => {
                store.getState().applyConfiguration(undone.before);
                setUndo(null);
              }}
              className={`${buttonClass} border-slate-700 text-slate-300 hover:border-slate-500`}
            >
              Undo
            </button>
          </p>
        )}
        {current?.fromRequest && remixes && remixes.length > 0 && (
          <p>Remixed from your typed request.</p>
        )}
        {current && current.notUsed.length > 0 && (
          <p>
            Left out, because {current.notUsed.length === 1 ? "it doesn't" : "they don't"} fit:{" "}
            {current.notUsed.join(", ")}.
          </p>
        )}
        {remixes?.length === 0 && <p>No remix fits. Try allowing more Forma.</p>}
        {unchanged && <p>This build already fits your limits. Nothing needs to change.</p>}
      </div>
      {remixes && remixes.length > 0 && (
        <>
          <ul className="divide-y divide-slate-800">
            {remixes.map((r) => (
              <RemixCard
                key={r.remixKind}
                remix={r}
                goal={current!.goal}
                askedOut={current!.askedOut}
                onUse={() => use(r)}
              />
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Scores are this site&apos;s {BUILD_GOALS[current!.goal]} score. Using a remix replaces
            your mods and Forma; nothing is saved until you save.
          </p>
        </>
      )}
    </section>
  );
}
