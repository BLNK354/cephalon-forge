"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  BUILD_GOALS,
  WEAPON_GOALS,
  type BuildGoal,
  type WeaponBuildGoal,
} from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { fieldClass } from "@/features/community/styles";
import {
  builderPathFor,
  clearHandOff,
  handOff,
  isWeaponRequest,
  peekHandOff,
  readBuildRequest,
  type ReadRequest,
} from "@/services/buildRequest";

const MAX_TEXT = 300;
const SLOW_AFTER_MS = 6000;
const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";

type State =
  | { kind: "idle" }
  | { kind: "reading"; slow: boolean }
  | { kind: "read"; request: ReadRequest; left: number }
  | { kind: "offTopic"; left: number }
  | { kind: "error"; message: string };

const leftText = (n: number) =>
  `${n === 0 ? "No" : n} typed request${n === 1 ? "" : "s"} left today.`;

function Row(props: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-24 shrink-0 text-slate-400">{props.label}</dt>
      <dd className="text-slate-100">{props.children}</dd>
    </div>
  );
}

/** What the AI read, for the player to check before anything is made. */
function ReadBack(props: {
  request: ReadRequest;
  /** The Warframe or weapon whose builder this is, if any. */
  pageId?: string;
  maxForma: number;
  goal: BuildGoal;
  weaponGoal: WeaponBuildGoal;
}) {
  const { request } = props;
  const names = (list: { name: string }[]) => list.map((m) => m.name).join(", ");
  const leaveOut = [
    ...request.exclude.map((m) => m.name),
    ...(request.noPrimed ? ["every Primed mod"] : []),
  ];
  const notNamed = props.pageId ? "Not named, so this one" : "Not named";
  return (
    <dl className="mt-2 space-y-1 text-sm">
      {isWeaponRequest(request) ? (
        <>
          <Row label="Weapon">
            {request.weapon?.name ??
              (request.unknownWeapon
                ? `"${request.unknownWeapon}" isn't a weapon this site knows`
                : notNamed)}
          </Row>
          <Row label="Goal">
            {request.weaponGoal
              ? WEAPON_GOALS[request.weaponGoal]
              : `Not said, so ${WEAPON_GOALS[props.weaponGoal]}`}
          </Row>
        </>
      ) : (
        <>
          <Row label="Warframe">
            {request.warframe?.name ??
              (request.unknownWarframe
                ? `"${request.unknownWarframe}" isn't a Warframe this site knows`
                : notNamed)}
          </Row>
          <Row label="Goal">
            {request.goal ? BUILD_GOALS[request.goal] : `Not said, so ${BUILD_GOALS[props.goal]}`}
          </Row>
        </>
      )}
      <Row label="Most Forma">{request.maxForma ?? `Not said, so ${props.maxForma}`}</Row>
      {request.include.length > 0 && <Row label="Must have">{names(request.include)}</Row>}
      {leaveOut.length > 0 && <Row label="Leave out">{leaveOut.join(", ")}</Row>}
      {request.unknownMods.length > 0 && (
        <Row label="Not found">
          {request.unknownMods.map((m) => `"${m}"`).join(", ")}. Check the spelling, or pick these
          yourself.
        </Row>
      )}
    </dl>
  );
}

/**
 * A request in the player's own words, read by AI into the build maker's settings.
 * In a builder, `warframeId` or `weaponId` is what's being edited and `onUse` makes the
 * builds; elsewhere, the request opens the builder of the Warframe or weapon it names.
 */
export function BuildRequest(props: {
  warframeId?: string;
  weaponId?: string;
  /** The Most Forma setting used when the request doesn't say. */
  maxForma?: number;
  /** The goal used when the request doesn't say. */
  goal?: BuildGoal;
  weaponGoal?: WeaponBuildGoal;
  onUse?: (request: ReadRequest) => void;
  /** Text of the button that hands the request to `onUse`. */
  useLabel?: string;
}) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const inputId = useId();
  // A request read on another page for this Warframe shows up ready to check. Nothing
  // renders before sign-in is known, so this can't differ from the server's render.
  const pageId = props.weaponId ?? props.warframeId;
  const page = props.weaponId ? "weapon" : props.warframeId ? "warframe" : undefined;
  const [initial] = useState(() => (pageId ? peekHandOff(pageId) : null));
  const [text, setText] = useState(initial?.text ?? "");
  const [state, setState] = useState<State>(
    initial ? { kind: "read", request: initial.request, left: -1 } : { kind: "idle" },
  );
  useEffect(() => {
    if (initial) clearHandOff();
  }, [initial]);

  useEffect(() => {
    if (state.kind !== "reading" || state.slow) return;
    const timer = setTimeout(() => setState({ kind: "reading", slow: true }), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function read(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !text.trim() || state.kind === "reading") return;
    setState({ kind: "reading", slow: false });
    try {
      const reply = await readBuildRequest(user, text.trim(), page);
      setState(
        "offTopic" in reply
          ? { kind: "offTopic", left: reply.left }
          : { kind: "read", request: reply.request, left: reply.left },
      );
    } catch (err) {
      setState({ kind: "error", message: (err as Error).message });
    }
  }

  /** True when the request is for what this builder edits, or names nothing of its kind. */
  const forThisPage = (request: ReadRequest) => {
    if (!props.onUse || !page) return false;
    if (isWeaponRequest(request) !== (page === "weapon")) return false;
    const target = page === "weapon" ? request.weapon?.id : request.warframe?.id;
    return !target || target === pageId;
  };

  function use(request: ReadRequest) {
    if (forThisPage(request)) {
      props.onUse!(request);
      return;
    }
    const path = builderPathFor(request);
    if (!path) return;
    handOff(request, text.trim());
    router.push(path);
  }

  if (!ready) return null;
  if (!user) {
    return (
      <p className="mt-2 text-sm text-slate-400">
        <Link
          href={`/sign-in?next=${encodeURIComponent(path)}`}
          className="text-cyan-300 underline-offset-2 hover:underline"
        >
          Sign in
        </Link>{" "}
        to describe a build in your own words.
      </p>
    );
  }

  const request = state.kind === "read" ? state.request : null;
  const here = request ? forThisPage(request) : false;
  const elsewhere = request && !here ? (request.weapon ?? request.warframe) : null;
  const canUse = request && (here || (elsewhere && builderPathFor(request)));

  return (
    <div className="mt-2">
      <form onSubmit={read}>
        <label htmlFor={inputId} className="block text-xs text-slate-400">
          Describe the build you want
        </label>
        <textarea
          id={inputId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_TEXT}
          rows={2}
          placeholder={
            page === "weapon"
              ? "Crit build, at most 2 Forma, no Primed mods"
              : "Saryn nuke for Steel Path, at most 4 Forma, without Blind Rage"
          }
          className={`${fieldClass} w-full resize-y`}
        />
        <button
          type="submit"
          disabled={state.kind === "reading" || !text.trim()}
          className={`${buttonClass} mt-2 border-cyan-400/60 text-cyan-100 hover:border-cyan-300 disabled:opacity-60`}
        >
          {state.kind === "reading" ? "Reading…" : "Read my request"}
        </button>
      </form>
      <div role="status" className="mt-2 text-sm text-slate-300">
        {state.kind === "reading" &&
          (state.slow
            ? "The AI is slow right now. Still working, this can take up to a minute…"
            : "Reading your request…")}
        {state.kind === "error" && <p className="text-amber-200">{state.message}</p>}
        {state.kind === "offTopic" && (
          <p>
            That doesn&apos;t look like a build request. Try naming a Warframe or weapon and what
            the build should do. {leftText(state.left)}
          </p>
        )}
      </div>
      {request && (
        <div className="mt-2 rounded-md border border-violet-400/40 bg-violet-950/20 p-3">
          <p className="text-xs font-medium tracking-wide text-violet-200 uppercase">
            Read by AI · check it before using
          </p>
          <ReadBack
            request={request}
            pageId={here ? pageId : undefined}
            maxForma={props.maxForma ?? 4}
            goal={props.goal ?? "general"}
            weaponGoal={props.weaponGoal ?? "sustained"}
          />
          {canUse && (
            <button
              type="button"
              onClick={() => use(request)}
              className={`${buttonClass} mt-3 border-cyan-400/60 text-cyan-100 hover:border-cyan-300`}
            >
              {elsewhere
                ? `Open ${elsewhere.name} in the builder`
                : (props.useLabel ?? "Make builds with these")}
            </button>
          )}
          {!canUse && (
            <p className="mt-2 text-sm text-slate-300">
              Name a Warframe or weapon to make a build.
            </p>
          )}
          <p className="mt-2 text-xs text-slate-400">
            The AI only reads your words into these settings. The builds come from this site&apos;s
            own calculations.
            {state.kind === "read" && state.left >= 0 && ` ${leftText(state.left)}`}
          </p>
        </div>
      )}
    </div>
  );
}
