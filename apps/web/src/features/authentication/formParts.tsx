import type { ReactNode } from "react";

export function Step(props: { title: string; intro: string; children: ReactNode }) {
  return (
    <>
      <h1 className="text-2xl font-semibold text-slate-50">{props.title}</h1>
      <p className="mt-2 text-sm text-slate-400">{props.intro}</p>
      <div className="mt-8">{props.children}</div>
    </>
  );
}

export function Field(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  type?: string;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={props.id} className="text-sm font-medium text-slate-300">
        {props.label}
      </label>
      <input
        id={props.id}
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        maxLength={props.maxLength}
        required
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        aria-describedby={props.hint && `${props.id}-hint`}
        className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-cyan-400 focus:outline-none"
      />
      {props.hint && (
        <p id={`${props.id}-hint`} className="mt-1 text-xs text-slate-400">
          {props.hint}
        </p>
      )}
    </div>
  );
}
