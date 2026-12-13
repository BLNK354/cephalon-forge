/** Classes for a slot's current state. The looks are in globals.css. */
export function slotState(s: {
  selected: boolean;
  hasError: boolean;
  drop: { over: boolean; blocked: boolean };
  ready: boolean;
  dragging: boolean;
}): string {
  return [
    s.hasError && "slot-error",
    s.selected && "slot-selected",
    s.ready && "slot-ready",
    s.drop.over && "slot-over",
    s.drop.blocked && "slot-blocked",
    s.dragging && "opacity-30",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Small × in a slot's corner, for taking an item out without dragging it. */
export function UnequipButton(props: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Unequip ${props.name}`}
      onClick={props.onClick}
      className="absolute -top-2 -left-2 z-20 h-7 w-7 rounded-full border border-slate-600 bg-slate-950 text-sm leading-none text-slate-300 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:border-rose-400 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-cyan-300"
    >
      ×
    </button>
  );
}

export function RankPips({ rank, max }: { rank: number; max: number }) {
  return (
    <span className="mt-1 flex justify-center gap-0.5" aria-hidden>
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          className={`h-1 w-1.5 rounded-full ${i < rank ? "bg-cyan-200 shadow-[0_0_4px_#67e8f9]" : "bg-slate-600/70"}`}
        />
      ))}
    </span>
  );
}
