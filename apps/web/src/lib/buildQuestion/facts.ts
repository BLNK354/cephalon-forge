import {
  calculateBuild,
  explainItem,
  scoreGoals,
  survivableLevel,
  COMMUNITY_RULES,
  type BuildEngineInput,
  type StatLine,
  type WarframeStats,
} from "@cephalon-forge/build-engine";
import { getAbility } from "@cephalon-forge/game-data";
import { BUILD_GOALS, type BuildGoal } from "@cephalon-forge/shared";
import { engineCatalog } from "../engineCatalog";

/*
 * Everything the site has calculated about one build, as plain text. A question about
 * the build is answered from this sheet alone, so every number the AI may use is here.
 * Numbers are rounded the same way everywhere, which lets the answer be checked against it.
 */

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
const signedPct = (n: number) => `${n >= 0 ? "+" : ""}${pct(n)}`;
const num = (n: number) => `${Math.round(n * 100) / 100}`;

function statText(line: StatLine): string {
  if (line.unit === "percent") return pct(line.value ?? 1);
  if (line.unit === "multiplier") return `${num(line.value ?? 0)}x`;
  if (line.unit === "count") return `+${line.flat}`;
  if (line.flat === 0) return signedPct(line.bonus);
  if (line.bonus === 0) return `+${line.flat}`;
  return `${signedPct(line.bonus)}, +${line.flat}`;
}

function slotName(slotId: string): string {
  if (/^aura(-\d+)?$/.test(slotId)) return "Aura";
  if (slotId === "exilus") return "Exilus";
  const m = /^(mod|arcane|shard)-(\d+)$/.exec(slotId);
  if (!m) return slotId;
  return `${{ mod: "Mod", arcane: "Arcane", shard: "Archon Shard" }[m[1] as "mod"]} ${m[2]}`;
}

const POLARITY_RELATION: Record<string, string> = {
  match: "matching polarity, costs less",
  mismatch: "different polarity, costs more",
  neutral: "no polarity on the slot",
};

/** Most items listed per kind in the players section, to keep the sheet short. */
const PLAYER_ITEMS = 8;

/**
 * What liked player builds for this Warframe use, per goal, from the daily count. Counts,
 * not calculations: the sheet says so, so answers can say "players" and not "this build".
 */
export function playerFacts(warframeName: string, goals: WarframeStats["goals"]): string[] {
  const catalog = engineCatalog;
  const counted = (Object.keys(BUILD_GOALS) as BuildGoal[]).filter((g) => goals[g]);
  const lines = [
    "",
    `What players use. Counted once a day from public ${warframeName} builds with at least ${COMMUNITY_RULES.minLikes} likes, one build per player for each goal. These are counts of players' choices, not the site's calculation:`,
  ];
  if (counted.length === 0) {
    lines.push(`- No ${warframeName} builds have enough likes to count yet.`);
    return lines;
  }
  const name = (id: string, map: ReadonlyMap<string, { name: string }>) => map.get(id)?.name ?? id;
  for (const goal of counted) {
    const g = goals[goal]!;
    lines.push(
      `- ${BUILD_GOALS[goal]}: ${g.builds} liked builds from ${g.authors} players.` +
        (g.ready
          ? ""
          : ` That's fewer than the ${COMMUNITY_RULES.minBuilds} builds from ${COMMUNITY_RULES.minAuthors} players the build maker waits for, so treat it as a small sample.`),
    );
    const mods = (g.mods ?? []).slice(0, PLAYER_ITEMS);
    if (mods.length > 0) {
      lines.push(
        `  Mods, by share of those builds: ${mods.map((m) => `${name(m.id, catalog.mods)} ${pct(m.share)}`).join(", ")}.`,
      );
    }
    const arcanes = (g.arcanes ?? []).slice(0, PLAYER_ITEMS);
    if (arcanes.length > 0) {
      lines.push(
        `  Arcanes, by share: ${arcanes.map((a) => `${name(a.id, catalog.arcanes)} ${pct(a.share)}`).join(", ")}.`,
      );
    }
    const shards = (g.shards ?? []).slice(0, PLAYER_ITEMS);
    if (shards.length > 0) {
      lines.push(
        `  Archon Shards, average number per build: ${shards
          .map((s) => {
            const shard = catalog.shards.get(s.shardId);
            const effect = shard?.effects.find((e) => e.id === s.effectId);
            return `${shard?.name ?? s.shardId}${effect ? ` (${effect.text})` : ""} ${num(s.perBuild)}`;
          })
          .join(", ")}.`,
      );
    }
    const a = g.abilityStats;
    if (a) {
      lines.push(
        `  Their average ability stats: Strength ${pct(a.abilityStrength)}, Duration ${pct(a.abilityDuration)}, Efficiency ${pct(a.abilityEfficiency)}, Range ${pct(a.abilityRange)}.`,
      );
    }
  }
  return lines;
}

/**
 * The facts sheet, or null if the Warframe isn't known. With `players` (the daily count
 * for this Warframe), it ends with what players use.
 */
export function buildFacts(
  input: BuildEngineInput,
  players?: WarframeStats["goals"] | null,
): string | null {
  const catalog = engineCatalog;
  const warframe = catalog.warframes.get(input.warframeId);
  if (!warframe) return null;
  const result = calculateBuild(input, catalog);
  const lines: string[] = [];
  const add = (s: string) => lines.push(s);

  add(`Warframe: ${warframe.name}`);
  add(`Abilities: ${warframe.abilityIds.map((id) => getAbility(id)?.name ?? id).join(", ")}`);
  add(
    result.valid
      ? "Build status: valid."
      : `Build status: has problems: ${result.errors.map((e) => e.message).join(" ")}`,
  );
  for (const w of result.warnings) add(`Warning: ${w.message}`);
  const c = result.capacity;
  add(
    `Mod capacity: ${c.used} used of ${c.maximum}, ${c.remaining} left. Base ${c.base}` +
      `${input.configuration.orokinReactor ? " with an Orokin Reactor" : " without an Orokin Reactor"}, aura adds ${c.auraBonus}.`,
  );
  add(`Forma used: ${result.forma.total}.`);

  add("");
  add(
    "Stats. Ability stats are totals, where 100% is normal. Health, Shields, Energy, Armor and Sprint Speed are what the build adds on top of the Warframe's own values:",
  );
  for (const line of result.statLines) {
    let text = `- ${line.label}: ${statText(line)}`;
    if (line.energyCostMultiplier !== undefined) {
      text += ` (abilities cost ${pct(line.energyCostMultiplier)} of their normal energy; the lowest possible is 25%)`;
    }
    add(text);
  }
  const level = survivableLevel(warframe, result);
  add(
    `Final values at rank 30: Health ${level.health}, Shields ${level.shields}, Armor ${level.armor}.`,
  );
  add(
    `Max level: this build survives up to enemy level ${level.level} in the site's test ` +
      `(30 hits in a row from a Corrupted Heavy Gunner, ${Math.round(level.hitDamage)} damage each at that level). ` +
      "It counts health, shields and armor only, not abilities, healing or damage reduction.",
  );

  add("");
  add(
    "Equipped items, and what each one changes (the change, then the value with it and without it):",
  );
  const filled = [
    ...result.slots.filter((s) => s.modId),
    ...result.arcanes.filter((s) => s.arcaneId),
    ...result.shards.filter((s) => s.shardId),
  ];
  if (filled.length === 0) add("- Nothing is equipped.");
  for (const slot of filled) {
    let name = "";
    if ("modId" in slot && slot.modId) {
      const mod = catalog.mods.get(slot.modId);
      name = `${mod?.name ?? slot.modId}, rank ${slot.rank} of ${mod?.maxRank ?? "?"}, ${
        slot.drain < 0 ? `adds ${-slot.drain}` : `costs ${slot.drain}`
      } capacity${slot.relation ? ` (${POLARITY_RELATION[slot.relation] ?? slot.relation})` : ""}`;
    } else if ("arcaneId" in slot && slot.arcaneId) {
      const arcane = catalog.arcanes.get(slot.arcaneId);
      name = `${arcane?.name ?? slot.arcaneId}, rank ${slot.rank} of ${arcane?.maxRank ?? "?"}`;
    } else if ("shardId" in slot && slot.shardId) {
      const shard = catalog.shards.get(slot.shardId);
      const effect = shard?.effects.find((e) => e.id === slot.effectId);
      name = `${shard?.name ?? slot.shardId}${effect ? `: ${effect.text}` : ""}`;
    }
    add(`- ${slotName(slot.slotId)}: ${name}`);
    const why = explainItem(input, catalog, slot.slotId);
    if (!why) continue;
    if (!why.counted) add("  Not counted: it breaks a rule, so the calculation leaves it out.");
    for (const s of why.stats) {
      if (!s.a && !s.b) continue;
      const change = s.change
        ? [
            s.change.percent !== 0 && signedPct(s.change.percent),
            s.change.flat !== 0 && `${s.change.flat > 0 ? "+" : ""}${num(s.change.flat)}`,
          ]
            .filter(Boolean)
            .join(", ")
        : "";
      const direction =
        s.change && (s.change.percent < 0 || s.change.flat < 0) ? "lowers" : "raises";
      add(
        `  ${direction} ${s.label}${change ? ` by ${change}` : ""}: ${s.b ? statText(s.b) : "none"} with it, ${s.a ? statText(s.a) : "none"} without it`,
      );
    }
    if (why.energyCost) {
      const more = why.energyCost.with > why.energyCost.without;
      add(
        `  makes abilities cost ${more ? "more" : "less"} energy: ${pct(why.energyCost.with)} of normal with it, ${pct(why.energyCost.without)} without it`,
      );
    }
    if (why.level) {
      add(`  changes Max level: ${why.level.with} with it, ${why.level.without} without it`);
    }
    if (why.overCapacityWithout > 0) {
      add(`  Without it the build would be ${why.overCapacityWithout} over capacity.`);
    }
    if (why.efficiencyWasted) {
      add(
        "  Its Ability Efficiency is wasted: energy costs are already at the minimum without it.",
      );
    }
    for (const t of why.notCalculated) add(`  Not calculated by the site: "${t}"`);
    if (why.setBonus) add("  It belongs to a mod set; the set bonus isn't calculated.");
  }
  const empty = result.slots.filter((s) => !s.modId).map((s) => slotName(s.slotId));
  if (empty.length > 0) add(`Empty mod slots: ${empty.join(", ")}.`);

  add("");
  add("Goal scores (this site's own opinion of what suits each goal, 0 to 100):");
  for (const g of scoreGoals(result).scores) {
    const parts = g.parts
      .map(
        (p) =>
          `${p.label} ${p.points}/${p.maxPoints} (${p.kind === "total" ? pct(p.amount) : signedPct(p.amount)}, full points at ${p.kind === "total" ? pct(p.target) : signedPct(p.target)})`,
      )
      .join("; ");
    add(
      `- ${BUILD_GOALS[g.goal as BuildGoal]}: ${g.score}. ${parts}. Not in this score: ${g.notSeen}.`,
    );
  }
  if (players) lines.push(...playerFacts(warframe.name, players));
  return lines.join("\n");
}
