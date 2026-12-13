import type { PointerEvent } from "react";

/**
 * Pointer handlers that tilt an element in 3D. They only set CSS variables, so React
 * doesn't re-render; the `tilt` classes in globals.css do the rest (and switch it off
 * for people who prefer reduced motion).
 */
export const tiltHandlers = {
  onPointerMove(e: PointerEvent<HTMLElement>) {
    if (e.pointerType === "touch") return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    e.currentTarget.style.setProperty("--tx", x.toFixed(3));
    e.currentTarget.style.setProperty("--ty", y.toFixed(3));
  },
  onPointerLeave(e: PointerEvent<HTMLElement>) {
    e.currentTarget.style.setProperty("--tx", "0");
    e.currentTarget.style.setProperty("--ty", "0");
  },
};
