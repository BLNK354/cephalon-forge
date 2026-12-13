import { describe, expect, it } from "vitest";
import { DisplayNameSchema, searchTerms, searchWords } from "../src";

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

describe("search words", () => {
  it("ignores case, accents, punctuation and single letters", () => {
    expect(searchWords("Élan's 4x Nuke!")).toEqual(["elan", "4x", "nuke"]);
  });

  it("finds a build by the start of any word in its name or Warframe", () => {
    const terms = searchTerms("Spore storm", "Saryn Prime");
    for (const word of ["sp", "spore", "stor", "sar", "prime"]) expect(terms).toContain(word);
    expect(terms).not.toContain("pore");
    expect(searchTerms("ab cd ".repeat(99)).length).toBeLessThanOrEqual(150);
  });
});
