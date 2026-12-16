"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import { useAuth } from "@/features/authentication/AuthProvider";
import { fieldClass } from "@/features/community/styles";
import { askAboutBuild } from "@/services/buildQuestion";
import { useEditor, useEditorStore } from "./EditorContext";

const MAX_QUESTION = 300;
const SLOW_AFTER_MS = 6000;
const buttonClass =
  "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
const EXAMPLES = ["Why does my energy run out?", "Which mod adds the most strength?"];

type State =
  | { kind: "idle" }
  | { kind: "asking"; slow: boolean }
  | {
      kind: "answered";
      question: string;
      answer: string;
      answerable: boolean;
      left: number;
      /** The build the answer is about. */
      about: BuildConfiguration;
    }
  | { kind: "error"; message: string };

/** A question about the build being edited, answered by AI from the site's own numbers. */
export function BuildQuestion() {
  const { user, ready } = useAuth();
  const path = usePathname();
  const store = useEditorStore();
  const warframeId = useEditor((s) => s.warframe.id);
  const configuration = useEditor((s) => s.configuration);
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    if (state.kind !== "asking" || state.slow) return;
    const timer = setTimeout(() => setState({ kind: "asking", slow: true }), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const text = question.trim();
    if (!user || !text || state.kind === "asking") return;
    const about = store.getState().configuration;
    setState({ kind: "asking", slow: false });
    try {
      const reply = await askAboutBuild(user, text, warframeId, about);
      setState({ kind: "answered", question: text, ...reply, about });
    } catch (err) {
      setState({ kind: "error", message: (err as Error).message });
    }
  }

  return (
    <section aria-labelledby="question-heading" className="hud p-4">
      <h2 id="question-heading" className="hud-title">
        Ask about this build
      </h2>
      {ready && !user && (
        <p className="mt-2 text-sm text-slate-400">
          <Link
            href={`/sign-in?next=${encodeURIComponent(path)}`}
            className="text-cyan-300 underline-offset-2 hover:underline"
          >
            Sign in
          </Link>{" "}
          to ask questions about your build.
        </p>
      )}
      {ready && user && (
        <>
          <form onSubmit={ask} className="mt-2">
            <label htmlFor={inputId} className="block text-xs text-slate-400">
              Your question
            </label>
            <textarea
              id={inputId}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={MAX_QUESTION}
              rows={2}
              placeholder={EXAMPLES[0]}
              className={`${fieldClass} w-full resize-y`}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={state.kind === "asking" || !question.trim()}
                className={`${buttonClass} border-cyan-400/60 text-cyan-100 hover:border-cyan-300 disabled:opacity-60`}
              >
                {state.kind === "asking" ? "Asking…" : "Ask"}
              </button>
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setQuestion(example)}
                  className="text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
                >
                  {example}
                </button>
              ))}
            </div>
          </form>
          <div role="status" className="mt-2 text-sm text-slate-300">
            {state.kind === "asking" &&
              (state.slow
                ? "The AI is slow right now. Still working, this can take up to a minute…"
                : "Working out an answer…")}
            {state.kind === "error" && <p className="text-amber-200">{state.message}</p>}
          </div>
          {state.kind === "answered" && (
            <div className="mt-2 rounded-md border border-violet-400/40 bg-violet-950/20 p-3">
              <p className="text-xs font-medium tracking-wide text-violet-200 uppercase">
                Answered by AI
              </p>
              <p className="mt-1 text-xs text-slate-400">&ldquo;{state.question}&rdquo;</p>
              <p className="mt-2 text-sm whitespace-pre-line text-slate-100">{state.answer}</p>
              {state.about !== configuration && (
                <p className="mt-2 text-xs text-amber-200">
                  Your build has changed since you asked, so this may be out of date.
                </p>
              )}
              <p className="mt-2 text-xs text-slate-400">
                The AI answers only from this site&apos;s calculations of your build, and every
                number in it was checked against them. It can still word things badly, so check the
                panels if something looks off.{" "}
                {`${state.left === 0 ? "No" : state.left} question${state.left === 1 ? "" : "s"} left today.`}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
