import { describe, expect, it } from "vitest";
import {
  GameDataManifestSchema,
  SaveBuildRequestSchema,
  UpdateBuildRequestSchema,
  DeleteBuildRequestSchema,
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
  validation: { valid: true, errorCount: 0, warningCount: 0 },
  visibility: "private",
  createdAt: 1,
  updatedAt: 1,
};

const request = {
  name: validBuild.name,
  warframeId: validBuild.warframeId,
  gameDataVersion: validBuild.gameDataVersion,
  configuration: validBuild.configuration,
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

describe("build requests", () => {
  it("accepts a create request with only client-owned fields", () => {
    expect(SaveBuildRequestSchema.safeParse(request).success).toBe(true);
  });

  it("rejects requests that try to set server-owned fields", () => {
    for (const extra of [{ ownerId: "someone-else" }, { id: "x" }, { visibility: "private" }]) {
      expect(SaveBuildRequestSchema.safeParse({ ...request, ...extra }).success).toBe(false);
    }
  });

  it("requires a build id to update or delete", () => {
    expect(UpdateBuildRequestSchema.safeParse(request).success).toBe(false);
    expect(UpdateBuildRequestSchema.safeParse({ ...request, buildId: "abc" }).success).toBe(true);
    expect(DeleteBuildRequestSchema.safeParse({ buildId: "abc" }).success).toBe(true);
    expect(DeleteBuildRequestSchema.safeParse({}).success).toBe(false);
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
