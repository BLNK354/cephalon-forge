import { FAN_PROJECT_DISCLAIMER } from "@cephalon-forge/shared";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-800 px-6 py-6 text-xs leading-relaxed text-slate-500">
      <p className="mx-auto max-w-5xl">{FAN_PROJECT_DISCLAIMER}</p>
    </footer>
  );
}
