import { describe, expect, it } from "vitest";
import { COMPANION_PARTS } from "../src/authored/companion-parts";
import { IssueLog } from "../src/issues";
import { normalizeCompanionParts } from "../src/normalize/companions";

const part = (name: string, uniqueName: string) => ({ name, uniqueName, type: "Pet Resource" });
const allParts = COMPANION_PARTS.map((p) =>
  part(
    p.name,
    `/Lotus/Types/Friendly/Pets/${p.modular === "moa" ? "MoaPets" : "ZanukaPets"}/X/${p.name}`,
  ),
);

describe("MOA and Hound parts", () => {
  it("matches every part in the source to its hand-written stats", () => {
    const log = new IssueLog();
    const parts = normalizeCompanionParts(allParts, [], "test", log);
    expect(parts).toHaveLength(COMPANION_PARTS.length);
    // Hound Brackets and Stabilizers name their precepts, which aren't in this test.
    expect(log.errors.every((e) => e.code === "MISSING_REFERENCE")).toBe(true);
  });

  it("fails on a part without stats, or stats for a part the source lacks", () => {
    const log = new IssueLog();
    const source = [
      ...allParts.slice(1),
      part("Novel Gyro", "/Lotus/Types/Friendly/Pets/MoaPets/MoaPetParts/MoaPetPayloadNovel"),
    ];
    normalizeCompanionParts(source, [], "test", log);
    const unauthored = log.errors.filter((e) => e.code === "UNAUTHORED_PART");
    expect(unauthored.map((e) => e.message)).toEqual([
      expect.stringContaining("Novel Gyro"),
      expect.stringContaining(COMPANION_PARTS[0]!.name),
    ]);
  });
});
