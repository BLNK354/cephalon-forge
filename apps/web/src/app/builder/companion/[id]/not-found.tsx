import Link from "next/link";

export default function CompanionBuilderNotFound() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-50">Companion not found</h1>
      <p className="mt-2 text-slate-400">This companion isn&apos;t in the current data release.</p>
      <Link href="/companions" className="mt-4 inline-block text-cyan-300 hover:underline">
        Pick a companion
      </Link>
    </div>
  );
}
