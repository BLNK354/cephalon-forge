import Link from "next/link";

export default function RailjackBuilderNotFound() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-50">Railjack not found</h1>
      <p className="mt-2 text-slate-400">The Railjack builder is at one address.</p>
      <Link
        href="/builder/railjack/railjack"
        className="mt-4 inline-block text-cyan-300 hover:underline"
      >
        Open the Railjack builder
      </Link>
    </div>
  );
}
