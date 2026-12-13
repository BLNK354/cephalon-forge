"use client";

import { FrameScene } from "@/components/game/FrameScene";
import { useEditor } from "./EditorContext";
import { ShardSockets } from "./ExtrasGrid";

/** The Warframe on its platform, with the Archon Shard sockets set into the front. */
export function FrameStage() {
  const warframe = useEditor((s) => s.warframe);
  return (
    <div className="hud p-0 pb-4">
      <FrameScene id={warframe.id} name={warframe.name} className="h-72 sm:h-80 xl:h-96" />
      <div className="relative z-10 -mt-6 px-4">
        <ShardSockets />
      </div>
    </div>
  );
}
