import { describe, expect, it } from "vitest";
import { kdriveMods, kdrives, manifest } from "@cephalon-forge/game-data";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import {
  calculateKDriveBuild,
  createKDriveConfiguration,
  VEHICLES,
  vehicleSlotProblem,
  type KDriveCatalog,
} from "../src";

const catalog: KDriveCatalog = {
  kdrives: new Map(kdrives.map((k) => [k.id, k])),
  kdriveMods: new Map(kdriveMods.map((m) => [m.id, m])),
};
const v = manifest.version;
const board = (id: string) => catalog.kdrives.get(id)!;

function withMods(id: string, mods: [string, number][], reactor = true): BuildConfiguration {
  const base = createKDriveConfiguration(board(id));
  return {
    ...base,
    orokinReactor: reactor,
    slots: base.slots.map((s, i) =>
      mods[i] ? { ...s, modId: mods[i]![0], rank: mods[i]![1] } : s,
    ),
  };
}

const calc = (id: string, configuration: BuildConfiguration) =>
  calculateKDriveBuild({ kdriveId: id, gameDataVersion: v, configuration }, catalog);

describe("K-Drive calculation", () => {
  it("has 8 slots, 60 capacity with a Reactor, and the wiki's base stats", () => {
    const r = calc("bad-baby", createKDriveConfiguration(board("bad-baby")));
    expect(r.valid).toBe(true);
    expect(r.equipment).toBe("k-drive");
    expect(r.slots).toHaveLength(8);
    expect(r.capacity.base).toBe(60);
    expect(r.statLines.map((l) => [l.label, l.value])).toEqual([
      ["Speed", 18],
      ["Boost Speed", 21],
      ["Jump Height", 2.5],
      ["Jump Charge Time", 1.5],
    ]);
    expect(r.statLines.find((l) => l.statId === "jumpChargeTime")?.unit).toBe("seconds");
    expect(r.rules.map((u) => u.ruleId)).toContain("kdrive-stats");
    // No survival or ability stats on a K-Drive.
    expect(r.stats.health).toBe(0);
  });

  it("adds the speed, boost, jump and charge mods", () => {
    const r = calc(
      "runway",
      withMods("runway", [
        ["extreme-velocity", 5],
        ["nitro-boost", 5],
        ["venerdo-hoverdrive", 5],
        ["pop-top", 5],
        ["poppin-vert", 3],
        ["vapor-trail", 10],
      ]),
    );
    expect(r.valid).toBe(true);
    // 18 × 1.3, 21 × 1.3, 2.5 × 1.3, 1.5 × (1 − 0.6).
    expect(r.stats).toMatchObject({
      speed: 23.4,
      boostSpeed: 27.3,
      jumpHeight: 3.25,
      jumpChargeTime: 0.6,
    });
    // 4 drain at rank 0, +1 a rank: 9 + 9 + 9 + 9 + 7 + 14 = 57 of 60.
    expect(r.capacity.used).toBe(57);
  });

  it("refuses Archwing mods and the same mod twice", () => {
    const r = calc(
      "flatbelly",
      withMods("flatbelly", [
        ["extreme-velocity", 5],
        ["extreme-velocity", 5],
      ]),
    );
    expect(r.valid).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain("DUPLICATE_MOD");
    const archwingMod = {
      ...kdriveMods[0]!,
      id: "morphic-transformer",
      compatibility: { kind: "rule" as const, archwingIds: ["odonata"] },
    };
    expect(vehicleSlotProblem("k-drive", archwingMod, board("flatbelly"))?.code).toBe(
      "WRONG_KDRIVE",
    );
  });

  it("uses the K-Drive rules and version", () => {
    expect(VEHICLES["k-drive"]).toMatchObject({ normalSlots: 8, baseCapacity: 30, rank: 30 });
    expect(VEHICLES["k-drive"].rules.abilities).toBeNull();
  });
});
