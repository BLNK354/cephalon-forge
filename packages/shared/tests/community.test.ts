import { describe, expect, it } from "vitest";
import { DisplayNameSchema } from "../src";

describe("DisplayNameSchema", () => {
  it("accepts game-style names", () => {
    for (const name of ["Tenno", "x_Ash.Main-99", " Saryn "])
      expect(DisplayNameSchema.safeParse(name).success).toBe(true);
  });

  it("rejects short, long, odd and reserved names", () => {
    for (const name of ["ab", "x".repeat(25), "two words", "_ash", "<b>ash</b>", "Admin"])
      expect(DisplayNameSchema.safeParse(name).success).toBe(false);
  });
});
