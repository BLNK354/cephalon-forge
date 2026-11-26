import { describe, expect, it } from "vitest";
import {
  createConfiguration,
  setMod,
  setPolarity,
  CALCULATION_VERSION,
} from "@cephalon-forge/build-engine";
import { getWarframe, manifest } from "@cephalon-forge/game-data";
import { SCHEMA_VERSION, type SaveBuildRequest } from "@cephalon-forge/shared";
import { BuildRejected, prepareBuild } from "../src/builds/prepare";

const saryn = getWarframe("saryn-prime")!;

function request(overrides: Partial<SaveBuildRequest> = {}): SaveBuildRequest {
  return {
    name: "  Nuke Saryn  ",
    warframeId: saryn.id,
    gameDataVersion: manifest.version,
    configuration: setMod(createConfiguration(saryn), "mod-1", "intensify", 5),
    ...overrides,
  };
}

describe("prepareBuild", () => {
  it("stamps versions, private visibility and a validation summary", () => {
    const fields = prepareBuild(request(), 123);
    expect(fields).toMatchObject({
      name: "Nuke Saryn",
      gameDataVersion: manifest.version,
      schemaVersion: SCHEMA_VERSION,
      calculationVersion: CALCULATION_VERSION,
      visibility: "private",
      updatedAt: 123,
      validation: { valid: true, errorCount: 0 },
    });
  });

  it("rejects an outdated data release", () => {
    expect(() => prepareBuild(request({ gameDataVersion: "v0" }), 1)).toThrow(BuildRejected);
  });

  it("rejects data-integrity problems: unknown Warframe, mod, slot, rank, polarity", () => {
    const bad: SaveBuildRequest[] = [
      request({ warframeId: "not-a-frame" }),
      request({ configuration: setMod(createConfiguration(saryn), "mod-1", "not-a-mod", 0) }),
      request({ configuration: setMod(createConfiguration(saryn), "mod-99", "intensify", 0) }),
      request({ configuration: setMod(createConfiguration(saryn), "mod-1", "intensify", 99) }),
      request({ configuration: setPolarity(createConfiguration(saryn), "mod-1", "sparkles") }),
    ];
    for (const r of bad) {
      expect(() => prepareBuild(r, 1)).toThrow(BuildRejected);
    }
  });

  it("saves a work-in-progress with gameplay problems, marked invalid", () => {
    let c = setMod(createConfiguration(saryn), "mod-1", "intensify", 5);
    c = setMod(c, "mod-2", "umbral-intensify", 5); // variant clash
    const fields = prepareBuild(request({ configuration: c }), 1);
    expect(fields.validation.valid).toBe(false);
    expect(fields.validation.errorCount).toBeGreaterThan(0);
  });
});
