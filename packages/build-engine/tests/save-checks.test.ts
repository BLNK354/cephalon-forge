import { describe, expect, it } from "vitest";
import { blockingSaveErrors, calculateBuild, createConfiguration, setMod } from "../src";
import { catalog, mod, warframe } from "./fixtures";

const frame = warframe();
const intensify = mod({ id: "intensify", name: "Intensify", baseDrain: 6 });
const primed = mod({ id: "primed-intensify", name: "Primed Intensify", baseDrain: 6 });
const cat = catalog([frame], [intensify, primed]);
const run = (c: ReturnType<typeof createConfiguration>) =>
  calculateBuild({ warframeId: frame.id, gameDataVersion: "v1", configuration: c }, cat);

describe("blockingSaveErrors", () => {
  it("blocks corrupt configurations", () => {
    const r = run(setMod(createConfiguration(frame), "mod-1", "no-such-mod", 0));
    expect(blockingSaveErrors(r).map((e) => e.code)).toEqual(["UNKNOWN_MOD"]);
  });

  it("lets gameplay problems through so drafts can be saved", () => {
    let c = setMod(createConfiguration(frame), "mod-1", "intensify", 5);
    c = setMod(c, "mod-2", "primed-intensify", 5);
    const r = run(c);
    expect(r.valid).toBe(false);
    expect(blockingSaveErrors(r)).toEqual([]);
  });
});
