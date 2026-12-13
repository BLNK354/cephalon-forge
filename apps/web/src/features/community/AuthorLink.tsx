import Link from "next/link";

export function AuthorLink({ name }: { name: string | null }) {
  if (!name) return <span>an unknown player</span>;
  return (
    <Link
      href={`/players/${name}`}
      prefetch={false}
      className="font-medium text-slate-200 underline decoration-slate-600 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
    >
      {name}
    </Link>
  );
}
