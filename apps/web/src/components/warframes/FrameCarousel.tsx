"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { GameArt } from "@/components/game/GameArt";
import type { WarframeSummary } from "./WarframeCatalog";
import { VARIANT_LABEL } from "./labels";

/** How many Warframes stand on each side of the one in front. */
const SIDE = 3;
/** Pixels of dragging that turn the ring by one Warframe. */
const DRAG_STEP = 110;

const arrow =
  "absolute top-1/2 z-20 h-12 w-12 -translate-y-1/2 rounded-full border border-slate-600 bg-slate-950/70 text-2xl leading-none text-slate-200 hover:border-amber-200 hover:text-amber-100 focus-visible:outline-2 focus-visible:outline-cyan-300";

/**
 * A ring of Warframes to spin through, by dragging, the arrow keys or the buttons.
 * It's an extra way in: the list under it has the same links.
 */
export function FrameCarousel(props: { warframes: WarframeSummary[]; hrefBase: string }) {
  const { warframes } = props;
  const count = warframes.length;
  const [position, setPosition] = useState(0);
  const dragFrom = useRef<{ x: number; position: number } | null>(null);
  const dragged = useRef(false);

  if (count === 0) return null;
  const wrap = (n: number) => ((n % count) + count) % count;
  const current = warframes[wrap(position)]!;
  const side = Math.min(SIDE, Math.floor((count - 1) / 2));

  function onPointerDown(e: PointerEvent) {
    dragFrom.current = { x: e.clientX, position };
    dragged.current = false;
  }
  function onPointerMove(e: PointerEvent) {
    const from = dragFrom.current;
    if (!from) return;
    const steps = Math.round((from.x - e.clientX) / DRAG_STEP);
    if (steps !== 0) dragged.current = true;
    setPosition(from.position + steps);
  }
  const endDrag = () => {
    dragFrom.current = null;
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Choose a Warframe"
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setPosition((p) => p + 1);
        if (e.key === "ArrowLeft") setPosition((p) => p - 1);
      }}
    >
      <div
        className="frame-ring h-80 cursor-grab touch-pan-y active:cursor-grabbing sm:h-[26rem]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="frame-ring-floor" />
        {Array.from({ length: side * 2 + 1 }, (_, i) => {
          const absolute = position + i - side;
          const w = warframes[wrap(absolute)]!;
          const offset = i - side;
          return (
            <button
              // Keyed by place in the ring, so each one glides to its next spot.
              key={absolute}
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => !dragged.current && setPosition(absolute)}
              className="frame-ring-item"
              style={
                {
                  "--offset": offset,
                  "--distance": Math.abs(offset),
                  zIndex: 10 - Math.abs(offset),
                } as CSSProperties
              }
            >
              <GameArt
                folder="warframes"
                id={w.id}
                eager
                className="h-full w-full object-contain object-bottom"
                fallback={
                  <span className="font-display text-7xl text-cyan-300/60">
                    {w.name.slice(0, 2).toUpperCase()}
                  </span>
                }
              />
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label="Previous Warframe"
        onClick={() => setPosition((p) => p - 1)}
        className={`${arrow} left-1`}
      >
        ‹
      </button>
      <button
        type="button"
        aria-label="Next Warframe"
        onClick={() => setPosition((p) => p + 1)}
        className={`${arrow} right-1`}
      >
        ›
      </button>

      <div className="relative z-20 -mt-10 text-center">
        <div aria-live="polite">
          <p className="font-display text-4xl leading-none font-semibold tracking-wide text-slate-50 uppercase">
            {current.name}
          </p>
          <p className="mt-1 text-sm text-slate-300">
            {VARIANT_LABEL[current.variant]} · {current.abilityNames.join(", ")}
          </p>
        </div>
        <Link
          href={`${props.hrefBase}/${current.id}`}
          className="mt-3 inline-flex min-h-11 items-center rounded-sm bg-amber-200 px-8 font-display text-lg font-semibold tracking-wide text-slate-950 uppercase hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          Select
          <span className="sr-only"> {current.name}</span>
        </Link>
      </div>
    </section>
  );
}
