import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AbilityListSchema,
  ArcaneListSchema,
  GameDataManifestSchema,
  ModListSchema,
  SHARD_COLORS,
  ShardListSchema,
  WarframeListSchema,
} from "@cephalon-forge/shared";
import { currentRelease } from "../src/current.generated";
import {
  abilities,
  arcanes,
  getSpecificMods,
  getVariants,
  getWarframe,
  manifest,
  mods,
  shards,
  warframes,
} from "../src";

// These run against the real published data, so a bad release can't ship quietly.
describe("current release", () => {
  it("matches current.json", () => {
    const pointer = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../current.json"), "utf8"),
    ) as { currentVersion: string };
    expect(manifest.version).toBe(pointer.currentVersion);
  });

  it("passes every shared schema", () => {
    expect(() => GameDataManifestSchema.parse(currentRelease.manifest)).not.toThrow();
    expect(WarframeListSchema.safeParse(currentRelease.warframes).success).toBe(true);
    expect(AbilityListSchema.safeParse(currentRelease.abilities).success).toBe(true);
    expect(ModListSchema.safeParse(currentRelease.mods).success).toBe(true);
    expect(ArcaneListSchema.safeParse(currentRelease.arcanes).success).toBe(true);
    expect(ShardListSchema.safeParse(currentRelease.shards).success).toBe(true);
  });

  it("has counts matching its manifest", () => {
    expect(manifest.counts).toEqual({
      warframes: warframes.length,
      abilities: abilities.length,
      mods: mods.length,
      arcanes: arcanes.length,
      shards: shards.length,
    });
  });

  it("has unique ids and no dangling references", () => {
    for (const list of [warframes, abilities, mods, arcanes, shards]) {
      expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
    }
    const abilityIds = new Set(abilities.map((a) => a.id));
    for (const w of warframes) {
      for (const id of w.abilityIds) expect(abilityIds.has(id), `${w.id} → ${id}`).toBe(true);
    }
    for (const m of mods) {
      if (m.compatibility.kind === "warframe-specific") {
        for (const id of m.compatibility.warframeIds) {
          expect(getWarframe(id), `${m.id} → ${id}`).toBeDefined();
        }
      }
    }
  });

  it("has a regular and a Tauforged shard of every color, with the same effects", () => {
    for (const color of SHARD_COLORS) {
      const pair = shards.filter((s) => s.color === color);
      expect(pair.map((s) => s.tauforged).sort(), color).toEqual([false, true]);
      const [a, b] = pair.map((s) => s.effects.map((e) => e.id));
      expect(a).toEqual(b);
    }
  });

  it("records source, licence and raw snapshot hashes", () => {
    expect(manifest.source.license).toMatch(/MIT/);
    expect(manifest.source.attribution).toMatch(/WFCD/);
    expect(manifest.rawSnapshot?.length).toBeGreaterThan(0);
  });
});

describe("lookups", () => {
  it("finds variants in the same family", () => {
    const anyPrime = warframes.find((w) => w.variant === "prime")!;
    const variants = getVariants(anyPrime);
    expect(variants.every((v) => v.familyId === anyPrime.familyId)).toBe(true);
    expect(variants).not.toContainEqual(anyPrime);
  });

  it("returns family-specific mods for every variant", () => {
    const specific = mods.find((m) => m.compatibility.kind === "warframe-specific")!;
    if (specific.compatibility.kind !== "warframe-specific") throw new Error("unreachable");
    for (const id of specific.compatibility.warframeIds) {
      expect(getSpecificMods(getWarframe(id)!)).toContainEqual(specific);
    }
  });
});
