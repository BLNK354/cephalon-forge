import { describe, expect, it } from "vitest";
import { CALCULATION_VERSION, notCalculatedResult } from "../src";

describe("notCalculatedResult", () => {
  it("never claims a valid build while the engine is unimplemented", () => {
    const result = notCalculatedResult();
    expect(result.valid).toBe(false);
    expect(result.warnings.map((w) => w.code)).toContain("ENGINE_NOT_IMPLEMENTED");
    expect(result.stats).toEqual({});
  });

  it("stamps the calculation version", () => {
    expect(notCalculatedResult().calculationVersion).toBe(CALCULATION_VERSION);
  });
});
