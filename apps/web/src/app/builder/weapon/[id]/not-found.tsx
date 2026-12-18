import Link from "next/link";

export default function WeaponBuilderNotFound() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-50">Can&apos;t build this weapon yet</h1>
      <p className="mt-2 text-slate-400">
        The weapon isn&apos;t in the current data release, or it&apos;s a melee weapon: the melee
        builder comes next.
      </p>
      <Link href="/weapons" className="mt-4 inline-block text-cyan-300 hover:underline">
        Pick a weapon
      </Link>
    </div>
  );
}
