"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { plainButton } from "./styles";

/** Modal window. Mount it to open it; Escape and the × button call `onClose`. */
export function Dialog(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-slate-700 bg-slate-950 p-5 text-slate-200 shadow-2xl backdrop:bg-slate-950/75"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="dialog-title" className="font-display text-2xl font-semibold text-slate-50">
          {props.title}
        </h2>
        <button type="button" aria-label="Close" onClick={props.onClose} className={plainButton}>
          ×
        </button>
      </div>
      <div className="mt-4">{props.children}</div>
    </dialog>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-sm text-rose-300">
      {children}
    </p>
  ) : null;
}
