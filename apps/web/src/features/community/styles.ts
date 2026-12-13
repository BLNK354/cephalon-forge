/* Looks shared by the community forms. Apart from ui.tsx, so server components can use them. */

export const fieldClass =
  "mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none";

const buttonBase =
  "inline-flex min-h-10 items-center justify-center rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:opacity-60";
export const primaryButton = `${buttonBase} border-cyan-400 bg-cyan-400 font-medium text-slate-950 hover:bg-cyan-300`;
export const plainButton = `${buttonBase} border-slate-700 text-slate-200 hover:border-slate-500`;
export const dangerButton = `${buttonBase} border-slate-700 text-slate-300 hover:border-rose-400 hover:text-rose-200`;
