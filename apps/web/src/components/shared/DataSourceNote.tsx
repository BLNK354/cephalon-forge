import { manifest } from "@cephalon-forge/game-data";

/** Shows which data release a page is built from, with source and licence. */
export function DataSourceNote() {
  return (
    <aside
      aria-label="Data source"
      className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-xs leading-relaxed text-slate-400"
    >
      <p>
        <span className="font-semibold text-slate-300">Data release {manifest.version}</span> · game
        update {manifest.gameVersion} (as reported by source) · built{" "}
        {manifest.publishedAt.slice(0, 10)}
      </p>
      <p className="mt-1">{manifest.source.attribution}</p>
    </aside>
  );
}
