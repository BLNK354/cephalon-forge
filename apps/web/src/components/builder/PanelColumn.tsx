"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import {
  COLUMNS,
  movePanel,
  PANEL_NAMES,
  resetLayout,
  setArranging,
  useArranging,
  usePanelLayout,
  type Column,
  type PanelId,
} from "./panelLayout";

/*
 * Panels the player can move between the three columns. "Arrange panels" turns each one
 * into a small tile that can be dragged (mouse or touch) or moved with its arrow buttons,
 * so it also works from the keyboard. The panels stay mounted the whole time, so nothing
 * in them (like an answer from the AI) is lost.
 */

type DropAt = { column: Column; index: number } | null;
const DropContext = createContext<{ dropAt: DropAt; setDropAt: (at: DropAt) => void }>({
  dropAt: null,
  setDropAt: () => {},
});

export function PanelArranger({ children }: { children: ReactNode }) {
  const [dropAt, setDropAt] = useState<DropAt>(null);
  return <DropContext.Provider value={{ dropAt, setDropAt }}>{children}</DropContext.Provider>;
}

/** Where a panel would land if dropped at this point: above or below a tile, or a column's end. */
function dropAtPoint(x: number, y: number, dragged: HTMLElement): DropAt {
  for (const el of document.elementsFromPoint(x, y)) {
    if (!(el instanceof HTMLElement) || dragged.contains(el)) continue;
    const target = el.closest<HTMLElement>("[data-drop-column]");
    if (!target) continue;
    const column = target.dataset.dropColumn as Column;
    const index = Number(target.dataset.dropIndex);
    if (target.dataset.dropEnd !== undefined) return { column, index };
    const box = target.getBoundingClientRect();
    return { column, index: y < box.top + box.height / 2 ? index : index + 1 };
  }
  return null;
}

const arrowClass =
  "grid h-8 w-8 place-items-center rounded border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-30 disabled:hover:border-slate-700 disabled:hover:text-slate-300";

function Tile(props: { id: PanelId; column: Column; index: number; count: number }) {
  const { id, column, index, count } = props;
  const { dropAt, setDropAt } = useContext(DropContext);
  const drag = useRef<{ x: number; y: number; moving: boolean; at: DropAt } | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const name = PANEL_NAMES[id];
  const side = COLUMNS.indexOf(column);
  const arrows: { label: string; text: string; to: () => void; off: boolean }[] = [
    { label: "up", text: "↑", to: () => movePanel(id, column, index - 1), off: index === 0 },
    {
      label: "down",
      text: "↓",
      to: () => movePanel(id, column, index + 2),
      off: index === count - 1,
    },
    {
      label: "left",
      text: "←",
      to: () => movePanel(id, COLUMNS[side - 1]!, Infinity),
      off: side === 0,
    },
    {
      label: "right",
      text: "→",
      to: () => movePanel(id, COLUMNS[side + 1]!, Infinity),
      off: side === COLUMNS.length - 1,
    },
  ];

  const line = (at: number) =>
    dropAt?.column === column && dropAt.index === at ? (
      <div aria-hidden className="h-0.5 rounded bg-cyan-300" />
    ) : null;

  return (
    <div className="space-y-2">
      {index === 0 && line(0)}
      <div
        data-drop-column={column}
        data-drop-index={index}
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, moving: false, at: null };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moving && Math.hypot(dx, dy) < 6) return;
          d.moving = true;
          setOffset({ x: dx, y: dy });
          d.at = dropAtPoint(e.clientX, e.clientY, e.currentTarget);
          setDropAt(d.at);
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          setOffset(null);
          setDropAt(null);
          if (d?.moving && d.at) movePanel(id, d.at.column, d.at.index);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setOffset(null);
          setDropAt(null);
        }}
        style={
          offset
            ? {
                transform: `translate(${offset.x}px, ${offset.y}px)`,
                zIndex: 50,
                position: "relative",
              }
            : undefined
        }
        className={`hud flex cursor-grab touch-none items-center gap-2 p-3 select-none ${
          offset ? "cursor-grabbing opacity-90 shadow-lg shadow-cyan-950" : ""
        }`}
      >
        <span aria-hidden className="text-slate-500">
          ⠿
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-100">{name}</span>
        {arrows.map((a) => (
          <button
            key={a.text}
            type="button"
            onClick={a.to}
            disabled={a.off}
            aria-label={`Move ${name} ${a.label}`}
            className={arrowClass}
          >
            <span aria-hidden>{a.text}</span>
          </button>
        ))}
      </div>
      {line(index + 1)}
    </div>
  );
}

/** A column's movable panels, in the player's order. */
export function PanelColumn(props: { column: Column; panels: Record<PanelId, ReactNode> }) {
  const { column } = props;
  const layout = usePanelLayout();
  const arranging = useArranging();
  const { dropAt } = useContext(DropContext);
  const ids = layout[column];
  const atEnd = dropAt?.column === column && dropAt.index === ids.length;

  return (
    <>
      {ids.map((id, index) => (
        <div key={id} className="has-[>div:only-child:empty]:hidden">
          {arranging && <Tile id={id} column={column} index={index} count={ids.length} />}
          {/* Hidden, not removed, while arranging. */}
          <div className={arranging ? "hidden" : "contents"}>{props.panels[id]}</div>
        </div>
      ))}
      {arranging && (
        <div
          data-drop-column={column}
          data-drop-index={ids.length}
          data-drop-end=""
          className={`rounded-md border border-dashed p-4 text-center text-xs ${
            atEnd ? "border-cyan-300 text-cyan-200" : "border-slate-700 text-slate-500"
          }`}
        >
          Drop a panel here
        </div>
      )}
    </>
  );
}

/** Turns arranging on and off. Only shown where there are three columns. */
export function ArrangeButton() {
  const arranging = useArranging();
  const buttonClass =
    "min-h-10 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-cyan-300";
  return (
    <div className="hidden items-center gap-2 xl:flex">
      <button
        type="button"
        aria-pressed={arranging}
        onClick={() => setArranging(!arranging)}
        className={`${buttonClass} ${
          arranging
            ? "border-cyan-400 bg-cyan-400/10 text-cyan-100"
            : "border-slate-700 text-slate-300 hover:border-slate-500"
        }`}
      >
        {arranging ? "Done arranging" : "Arrange panels"}
      </button>
      {arranging && (
        <button
          type="button"
          onClick={resetLayout}
          className={`${buttonClass} border-slate-700 text-slate-300 hover:border-slate-500`}
        >
          Reset layout
        </button>
      )}
    </div>
  );
}
