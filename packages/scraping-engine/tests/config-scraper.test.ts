import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { parseSiteScraperConfig, runConfigScraper } from "../src/config-scraper.js";

describe("config scraper", () => {
  it("parses and runs the Ktronix config end-to-end", async () => {
    const raw = JSON.parse(
      readFileSync("configs/sites/ktronix-portatiles.json", "utf8")
    );
    const config = parseSiteScraperConfig(raw);

    const result = await runConfigScraper(config);

    expect(result.total).toBeGreaterThan(0);
    expect(result.payload.products.length).toBe(result.total);
    expect(result.payload.products[0]).toHaveProperty("name");
    expect(result.payload.products[0]).toHaveProperty("url");
    expect(result.outputPath).toMatch(/ktronix-portatiles-\d{4}-\d{2}-\d{2}\.json$/);
  }, 30000);

  it("parses the compact Ktronix config shape", () => {
    const raw = JSON.parse(
      readFileSync("configs/sites/ktronix-portatiles-compact.json", "utf8")
    );
    const config = parseSiteScraperConfig(raw);

    expect(config.categoryUrl).toBe("https://www.ktronix.com/computadores-tablet/computadores-portatiles/c/BI_104_KTRON");
    expect(config.provider.applicationId).toBe("QX5IPS1B1Q");
    expect(config.provider.facetFilters).toEqual(["allcategories_string_mv:BI_104_KTRON"]);
    expect(config.pipeline.output.filenameTemplate).toBe("{id}-{date}.json");
    expect(config.transforms?.url?.prefix).toBe("https://www.ktronix.com");
  });
});
