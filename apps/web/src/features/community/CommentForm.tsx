"use client";

import { COMMENT_MAX } from "@cephalon-forge/shared";
import type { User } from "firebase/auth";
import { useId, useState, type FormEvent } from "react";
import { addComment, type Comment } from "@/services/comments";
import { getDisplayName } from "@/services/community";
import { DisplayNameForm } from "./DisplayNameForm";
import { fieldClass, plainButton, primaryButton } from "./styles";
import { Dialog, ErrorText } from "./ui";
import { useAction } from "./useAction";
import { VerifyEmail } from "./VerifyEmail";

/** Writes a comment. First-timers verify their email and choose a name on the way. */
export function CommentForm(props: {
  user: User;
  buildId: string;
  /** The first comment of the thread this answers. */
  thread?: Comment;
  onPosted: (comment: Comment) => void;
  onCancel?: () => void;
}) {
  const { user, thread } = props;
  const id = useId();
  const { busy, error, run } = useAction();
  const [text, setText] = useState("");
  const [step, setStep] = useState<"verify" | "name" | null>(null);

  const post = (known: string | null = null) =>
    run(async () => {
      setStep(null);
      const name = known ?? (await getDisplayName(user.uid));
      if (!name) {
        setStep("name");
        return;
      }
      const posted = await addComment({ uid: user.uid, name }, props.buildId, text, thread ?? null);
      setText("");
      props.onPosted(posted);
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (user.emailVerified) post();
    else setStep("verify");
  }

  return (
    <>
      <form onSubmit={submit} className="space-y-2 text-sm">
        <label htmlFor={id} className="font-medium text-slate-300">
          {thread ? `Reply to ${thread.authorName ?? "this comment"}` : "Add a comment"}
        </label>
        <textarea
          id={id}
          rows={3}
          maxLength={COMMENT_MAX}
          autoFocus={Boolean(thread)}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={fieldClass}
        />
        <ErrorText>{error}</ErrorText>
        <div className="flex items-center gap-2">
          <button type="submit" disabled={busy || !text.trim()} className={primaryButton}>
            {busy ? "Posting…" : thread ? "Post reply" : "Post comment"}
          </button>
          {props.onCancel && (
            <button type="button" disabled={busy} onClick={props.onCancel} className={plainButton}>
              Cancel
            </button>
          )}
          {text.length > COMMENT_MAX - 100 && (
            <span className="text-xs text-slate-400">{COMMENT_MAX - text.length} left</span>
          )}
        </div>
      </form>
      {step && (
        <Dialog
          title={step === "verify" ? "Verify your email" : "Choose your public name"}
          onClose={() => setStep(null)}
        >
          {step === "verify" ? (
            <VerifyEmail user={user} purpose="to comment" onVerified={(name) => post(name)} />
          ) : (
            <DisplayNameForm uid={user.uid} current={null} onSaved={(name) => post(name)} />
          )}
        </Dialog>
      )}
    </>
  );
}
