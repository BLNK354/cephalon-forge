import { createConfiguration, setMod } from "@cephalon-forge/build-engine";
import { manifest, warframes } from "@cephalon-forge/game-data";
import { describe, expect, it } from "vitest";
import { unsupportedNumbers } from "./answer";
import { buildFacts } from "./facts";

function sarynFacts() {
  let c = createConfiguration(warframes.find((w) => w.id === "saryn-prime")!);
  c = setMod(c, "mod-1", "intensify", 5);
  c = setMod(c, "mod-2", "blind-rage", 10);
  return buildFacts({ warframeId: "saryn-prime", gameDataVersion: manifest.version, configuration: c })!;
}

describe("questions about a build", () => {
  it("lists the build's numbers and what each item changes", () => {
    const facts = sarynFacts();
    expect(facts).toContain("Warframe: Saryn Prime");
    expect(facts).toContain("- Mod 1: Intensify, rank 5 of 5");
    expect(facts).toMatch(/raises Ability Strength by \+30%: \d+% with it, \d+% without it/);
    expect(facts).toMatch(/lowers Ability Efficiency by -55%/);
    expect(facts).toMatch(/Max level: this build survives up to enemy level \d+/);
    expect(facts).toMatch(/- Nuke: \d+\./);
  });

  it("knows no Warframe it isn't given", () => {
    const c = createConfiguration(warframes[0]!);
    expect(
      buildFacts({ warframeId: "nope", gameDataVersion: manifest.version, configuration: c }),
    ).toBeNull();
  });

  it("finds numbers in an answer that the facts don't have", () => {
    const facts = "Ability Strength: 169%. Max level 74. Efficiency 75.5%";
    expect(unsupportedNumbers("Strength is 169% and level 74.", facts, "")).toEqual([]);
    expect(unsupportedNumbers("Efficiency is 75,5%.", facts, "")).toEqual([]);
    expect(unsupportedNumbers("Strength is 170%.", facts, "")).toEqual(["170"]);
    expect(unsupportedNumbers("Use 2 Forma and 3 mods.", facts, "")).toEqual([]);
    expect(unsupportedNumbers("At level 150 it won't last.", facts, "level 150?")).toEqual([]);
  });
});
