const COLOR = {
  a: "border-cyan-300/60 text-cyan-200",
  b: "border-amber-300/60 text-amber-200",
};

/** The letter that stands for one of the two builds. */
export function SideBadge({ side }: { side: "a" | "b" }) {
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-xs font-semibold ${COLOR[side]}`}
    >
      {side.toUpperCase()}
    </span>
  );
}
