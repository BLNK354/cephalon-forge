import Link from "next/link";

export default function NecramechBuilderNotFound() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-50">Necramech not found</h1>
      <p className="mt-2 text-slate-400">This Necramech isn&apos;t in the current data release.</p>
      <Link
        href="/archwings#necramechs"
        className="mt-4 inline-block text-cyan-300 hover:underline"
      >
        Pick a Necramech
      </Link>
    </div>
  );
}
