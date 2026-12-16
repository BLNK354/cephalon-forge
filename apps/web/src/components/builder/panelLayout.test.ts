import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, normalizeLayout, placePanel } from "./panelLayout";

describe("panel layout", () => {
  it("keeps each known panel once and adds missing ones where they go by default", () => {
    const layout = normalizeLayout({
      left: ["stats", "stats", "nope", 3],
      middle: ["score"],
      right: ["capacity"],
    });
    expect(layout.left).toEqual(["stats", "forma"]);
    expect(layout.middle).toEqual(["score"]);
    expect(layout.right).toEqual(["capacity", "slot", "question", "issues", "coverage"]);
    expect(normalizeLayout("junk")).toEqual(DEFAULT_LAYOUT);
  });

  it("moves panels within and between columns", () => {
    const down = placePanel(DEFAULT_LAYOUT, "slot", "right", 2);
    expect(down.right.slice(0, 3)).toEqual(["stats", "slot", "question"]);
    const up = placePanel(DEFAULT_LAYOUT, "stats", "right", 0);
    expect(up.right.slice(0, 2)).toEqual(["stats", "slot"]);
    const across = placePanel(DEFAULT_LAYOUT, "score", "left", Infinity);
    expect(across.left).toEqual(["capacity", "forma", "score"]);
    expect(across.right).not.toContain("score");
  });
});
