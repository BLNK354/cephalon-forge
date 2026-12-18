"use client";

import { useEffect, useState } from "react";
import {
  COMMUNITY_RULES,
  type GoalStats,
  type WeaponGoalStats,
} from "@cephalon-forge/build-engine";
import { GOAL_LABELS, type BuildGoal, type WeaponBuildGoal } from "@cephalon-forge/shared";
import type { PlayerStatsReply, WeaponPlayerStatsReply } from "@/lib/communityStats/read";

/*
 * The browser's side of player build counts. Loaded once per Warframe and kept for the
 * page; the server's answer is cached for hours, so this is cheap. Failing quietly is fine:
 * the build maker works the same without it.
 */

const loaded = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T | null> {
  let pending = loaded.get(path) as Promise<T | null> | undefined;
  if (!pending) {
    pending = fetch(path)
      .then((res) => (res.ok ? (res.json() as Promise<T>) : null))
      .catch(() => null);
    loaded.set(path, pending);
  }
  return pending;
}

export function fetchPlayerStats(warframeId: string): Promise<PlayerStatsReply | null> {
  return load(`/api/player-stats/${encodeURIComponent(warframeId)}`);
}

export function fetchWeaponPlayerStats(weaponId: string): Promise<WeaponPlayerStatsReply | null> {
  return load(`/api/player-stats/weapon/${encodeURIComponent(weaponId)}`);
}

function useLoaded<T>(id: string, fetcher: (id: string) => Promise<T | null>): T | null {
  const [reply, setReply] = useState<{ id: string; stats: T | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetcher(id).then((stats) => {
      if (!cancelled) setReply({ id, stats });
    });
    return () => {
      cancelled = true;
    };
  }, [id, fetcher]);
  return reply?.id === id ? reply.stats : null;
}

/** Null until loaded, or when the counts can't be loaded. */
export function usePlayerStats(warframeId: string): PlayerStatsReply | null {
  return useLoaded(warframeId, fetchPlayerStats);
}

/** Null until loaded, or when the counts can't be loaded. */
export function useWeaponPlayerStats(weaponId: string): WeaponPlayerStatsReply | null {
  return useLoaded(weaponId, fetchWeaponPlayerStats);
}

/** One sentence on how far a Warframe or weapon and goal is from being learned from. */
export function playerStatsText(
  goal: BuildGoal | WeaponBuildGoal,
  stats: GoalStats | WeaponGoalStats | undefined,
): string {
  const { minBuilds, minAuthors, minLikes } = COMMUNITY_RULES;
  const label = GOAL_LABELS[goal];
  const needs = `${minBuilds} builds from ${minAuthors} players with ${minLikes}+ likes each`;
  if (!stats) return `No liked ${label} builds from players yet. It learns from them at ${needs}.`;
  const counted = `${stats.builds} liked ${label} ${stats.builds === 1 ? "build" : "builds"} from ${stats.authors} ${stats.authors === 1 ? "player" : "players"}`;
  return stats.ready
    ? `Learning from ${counted}.`
    : `${counted[0]!.toUpperCase()}${counted.slice(1)} so far. It learns from them at ${needs}.`;
}
