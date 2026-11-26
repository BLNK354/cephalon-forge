import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Emulator round trips (sign-up, callable, Firestore) can be slow on first call.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
