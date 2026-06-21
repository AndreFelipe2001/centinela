import { describe, expect, it } from "vitest";

import { readPlatformConfig } from "../packages/infrastructure/src/config.js";

describe("platform config", () => {
  it("defaults to memory mode", () => {
    delete process.env.PLATFORM_MODE;
    const config = readPlatformConfig();
    expect(config.mode).toBe("memory");
  });

  it("switches to postgres mode from env", () => {
    process.env.PLATFORM_MODE = "postgres";
    const config = readPlatformConfig();
    expect(config.mode).toBe("postgres");
    delete process.env.PLATFORM_MODE;
  });
});
