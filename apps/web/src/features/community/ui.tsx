"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export const fieldClass =
  "mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none";

const buttonBase =
  "inline-flex min-h-10 items-center justify-center rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60";
export const primaryButton = `${buttonBase} border-cyan-400 bg-cyan-400 font-medium text-slate-950 hover:bg-cyan-300`;
export const plainButton = `${buttonBase} border-slate-700 text-slate-200 hover:border-slate-500`;
export const dangerButton = `${buttonBase} border-slate-700 text-slate-300 hover:border-rose-400 hover:text-rose-200`;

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
