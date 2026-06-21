import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { parseSiteScraperConfig, runConfigScraper } from "./config-scraper.js";

async function main() {
  const configArg = process.argv[2];
  if (!configArg) {
    throw new Error("Usage: npm run scrape:config -- <config-path>");
  }

  const configPath = resolve(configArg);
  const raw = JSON.parse(readFileSync(configPath, "utf8"));
  const config = parseSiteScraperConfig(raw);
  const result = await runConfigScraper(config);

  console.log(
    JSON.stringify(
      {
        scraperId: config.id,
        total: result.total,
        outputPath: result.outputPath
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
