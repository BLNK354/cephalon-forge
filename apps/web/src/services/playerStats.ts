"use client";

import { useEffect, useState } from "react";
import { COMMUNITY_RULES, type GoalStats } from "@cephalon-forge/build-engine";
import { BUILD_GOALS, type BuildGoal } from "@cephalon-forge/shared";
import type { PlayerStatsReply } from "@/lib/communityStats/read";

/*
 * The browser's side of player build counts. Loaded once per Warframe and kept for the
 * page; the server's answer is cached for hours, so this is cheap. Failing quietly is fine:
 * the build maker works the same without it.
 */

const loaded = new Map<string, Promise<PlayerStatsReply | null>>();

export function fetchPlayerStats(warframeId: string): Promise<PlayerStatsReply | null> {
  let pending = loaded.get(warframeId);
  if (!pending) {
    pending = fetch(`/api/player-stats/${encodeURIComponent(warframeId)}`)
      .then((res) => (res.ok ? (res.json() as Promise<PlayerStatsReply>) : null))
      .catch(() => null);
    loaded.set(warframeId, pending);
  }
  return pending;
}

/** Null until loaded, or when the counts can't be loaded. */
export function usePlayerStats(warframeId: string): PlayerStatsReply | null {
  const [reply, setReply] = useState<{ id: string; stats: PlayerStatsReply | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchPlayerStats(warframeId).then((stats) => {
      if (!cancelled) setReply({ id: warframeId, stats });
    });
    return () => {
      cancelled = true;
    };
  }, [warframeId]);
  return reply?.id === warframeId ? reply.stats : null;
}

/** One sentence on how far a Warframe and goal is from being learned from. */
export function playerStatsText(goal: BuildGoal, stats: GoalStats | undefined): string {
  const { minBuilds, minAuthors, minLikes } = COMMUNITY_RULES;
  const label = BUILD_GOALS[goal];
  const needs = `${minBuilds} builds from ${minAuthors} players with ${minLikes}+ likes each`;
  if (!stats) return `No liked ${label} builds from players yet. It learns from them at ${needs}.`;
  const counted = `${stats.builds} liked ${label} ${stats.builds === 1 ? "build" : "builds"} from ${stats.authors} ${stats.authors === 1 ? "player" : "players"}`;
  return stats.ready
    ? `Learning from ${counted}.`
    : `${counted[0]!.toUpperCase()}${counted.slice(1)} so far. It learns from them at ${needs}.`;
}
