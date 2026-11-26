import { describe, expect, it } from "vitest";
import {
  GameDataManifestSchema,
  SaveBuildRequestSchema,
  SavedWarframeBuildSchema,
  SCHEMA_VERSION,
} from "../src";

const validBuild = {
  id: "build-1",
  ownerId: "user-1",
  name: "Test build",
  warframeId: "test-frame",
  gameDataVersion: "v1",
  schemaVersion: SCHEMA_VERSION,
  calculationVersion: "0.0.0",
  configuration: {
    orokinReactor: true,
    slots: [{ slotId: "slot-1", modId: null, rank: 0 }],
    shards: [],
    arcanes: [],
  },
  visibility: "private",
  createdAt: 1,
  updatedAt: 1,
};

describe("SavedWarframeBuildSchema", () => {
  it("accepts a well-formed private build", () => {
    expect(SavedWarframeBuildSchema.safeParse(validBuild).success).toBe(true);
  });

  it("rejects public visibility in V0.1", () => {
    const result = SavedWarframeBuildSchema.safeParse({ ...validBuild, visibility: "public" });
    expect(result.success).toBe(false);
  });

  it("rejects negative and fractional ranks", () => {
    for (const rank of [-1, 1.5]) {
      const build = {
        ...validBuild,
        configuration: { ...validBuild.configuration, slots: [{ slotId: "s", modId: "m", rank }] },
      };
      expect(SavedWarframeBuildSchema.safeParse(build).success).toBe(false);
    }
  });

  it("rejects an empty or whitespace-only name", () => {
    expect(SavedWarframeBuildSchema.safeParse({ ...validBuild, name: "   " }).success).toBe(false);
  });
});

describe("SaveBuildRequestSchema", () => {
  it("strips server-owned fields like ownerId", () => {
    const parsed = SaveBuildRequestSchema.parse({ ...validBuild, ownerId: "someone-else" });
    expect(parsed).not.toHaveProperty("ownerId");
    expect(parsed).not.toHaveProperty("id");
  });
});

describe("GameDataManifestSchema", () => {
  it("requires license and attribution on the source", () => {
    const manifest = {
      version: "v1",
      schemaVersion: 1,
      gameVersion: "unverified",
      publishedAt: "2026-11-26T00:00:00Z",
      source: { dataset: "example", sourceVersion: "1.0.0", license: "", attribution: "x" },
      files: { warframes: "warframes.json" },
    };
    expect(GameDataManifestSchema.safeParse(manifest).success).toBe(false);
  });
});
