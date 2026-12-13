"use client";

import { GameArt } from "./GameArt";
import { tiltHandlers } from "./tilt";

/**
 * A Warframe on a platform. The art is a flat cutout, so the depth comes from layers
 * at different distances that shift as the pointer moves.
 */
export function FrameScene(props: { id: string; name: string; className?: string }) {
  return (
    <div aria-hidden className={`frame-scene ${props.className ?? ""}`} {...tiltHandlers}>
      <div className="frame-halo" />
      <div className="frame-platform" />
      <div className="frame-portrait">
        <GameArt
          folder="warframes"
          id={props.id}
          eager
          className="h-full w-full object-contain object-bottom"
          fallback={
            <span className="flex h-full items-center justify-center font-display text-8xl text-cyan-300/60">
              {props.name.slice(0, 2).toUpperCase()}
            </span>
          }
        />
      </div>
    </div>
  );
}
