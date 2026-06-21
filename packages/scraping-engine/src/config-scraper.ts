import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { z } from "zod";

const providerSchema = z.object({
  type: z.literal("algolia-category"),
  applicationId: z.string(),
  apiKey: z.string(),
  indexName: z.string(),
  facetFilters: z.array(z.string()).min(1),
  hitsPerPage: z.number().int().positive().max(1000).default(100)
});

const outputSchema = z.object({
  directory: z.string(),
  format: z.literal("json"),
  filenameTemplate: z.string()
});

const compactConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string().url(),
  via: z.object({
    algolia: z.object({
      app: z.string(),
      key: z.string(),
      index: z.string(),
      facet: z.union([z.string(), z.array(z.string()).min(1)]),
      size: z.number().int().positive().max(1000).default(100)
    })
  }),
  map: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  fix: z
    .object({
      url: z
        .object({
          prefix: z.string().optional()
        })
        .optional()
    })
    .optional(),
  out: z.string().default("artifacts/{id}-{date}.json")
});

const configSchema = z.object({
  id: z.string(),
  name: z.string(),
  categoryUrl: z.string().url(),
  provider: providerSchema,
  pipeline: z.object({
    steps: z.array(z.enum(["fetch-category-records", "normalize-products", "write-json"])).min(1),
    output: outputSchema
  }),
  mapping: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  transforms: z
    .object({
      url: z
        .object({
          prefix: z.string().optional()
        })
        .optional()
    })
    .optional()
});

export type SiteScraperConfig = z.infer<typeof configSchema>;
type CompactSiteScraperConfig = z.infer<typeof compactConfigSchema>;

type AlgoliaResult = {
  hits: Record<string, unknown>[];
  nbPages: number;
  nbHits: number;
};

function getPathValue(input: Record<string, unknown>, path: string): unknown {
  const segments = path.split(".");
  let current: unknown = input;

  for (const rawSegment of segments) {
    const match = rawSegment.match(/^([^\[]+)(?:\[(\d+)\])?$/);
    if (!match) {
      return undefined;
    }
    const [, key, indexText] = match;
    if (!current || typeof current !== "object" || !(key in (current as Record<string, unknown>))) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
    if (indexText !== undefined) {
      if (!Array.isArray(current)) {
        return undefined;
      }
      current = current[Number(indexText)];
    }
  }

  return current;
}

function resolveMappedValue(raw: Record<string, unknown>, mapping: string | string[]): unknown {
  const candidates = Array.isArray(mapping) ? mapping : [mapping];
  for (const candidate of candidates) {
    const value = getPathValue(raw, candidate);
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }
  return null;
}

function normalizeProduct(raw: Record<string, unknown>, config: SiteScraperConfig): Record<string, unknown> {
  const normalized = Object.fromEntries(
    Object.entries(config.mapping).map(([targetField, sourceMapping]) => [targetField, resolveMappedValue(raw, sourceMapping)])
  );

  if (typeof normalized.url === "string" && config.transforms?.url?.prefix) {
    const url = normalized.url.startsWith("http") ? normalized.url : `${config.transforms.url.prefix}${normalized.url}`;
    normalized.url = url;
  }

  return normalized;
}

async function fetchAlgoliaPage(config: SiteScraperConfig, page: number): Promise<AlgoliaResult> {
  const { applicationId, apiKey, indexName, facetFilters, hitsPerPage } = config.provider;
  const endpoint = `https://${applicationId}-dsn.algolia.net/1/indexes/*/queries`;
  const params = new URLSearchParams({
    query: "",
    hitsPerPage: String(hitsPerPage),
    page: String(page),
    facetFilters: JSON.stringify(facetFilters)
  }).toString();

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-algolia-application-id": applicationId,
      "x-algolia-api-key": apiKey
    },
    body: JSON.stringify({
      requests: [{ indexName, params }]
    })
  });

  if (!response.ok) {
    throw new Error(`Algolia request failed with status ${response.status}`);
  }

  const body = (await response.json()) as { results?: AlgoliaResult[] };
  const result = body.results?.[0];
  if (!result) {
    throw new Error("Algolia response did not include results[0]");
  }

  return result;
}

function applyFilenameTemplate(template: string, configId: string): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  return template.replaceAll("{id}", configId).replaceAll("{date}", date);
}

function compileCompactConfig(raw: CompactSiteScraperConfig): SiteScraperConfig {
  const outputPath = raw.out;
  const slashIndex = Math.max(outputPath.lastIndexOf("/"), outputPath.lastIndexOf("\\"));
  const directory = slashIndex >= 0 ? outputPath.slice(0, slashIndex) : "artifacts";
  const filenameTemplate = slashIndex >= 0 ? outputPath.slice(slashIndex + 1) : outputPath;

  return {
    id: raw.id,
    name: raw.name,
    categoryUrl: raw.url,
    provider: {
      type: "algolia-category",
      applicationId: raw.via.algolia.app,
      apiKey: raw.via.algolia.key,
      indexName: raw.via.algolia.index,
      facetFilters: Array.isArray(raw.via.algolia.facet) ? raw.via.algolia.facet : [raw.via.algolia.facet],
      hitsPerPage: raw.via.algolia.size
    },
    pipeline: {
      steps: ["fetch-category-records", "normalize-products", "write-json"],
      output: {
        directory: directory || "artifacts",
        format: "json",
        filenameTemplate: filenameTemplate || "{id}-{date}.json"
      }
    },
    mapping: raw.map,
    transforms: raw.fix
  };
}

export async function runConfigScraper(config: SiteScraperConfig) {
  const steps = new Set(config.pipeline.steps);
  let rawProducts: Record<string, unknown>[] = [];
  let normalizedProducts: Record<string, unknown>[] = [];
  let total = 0;

  if (steps.has("fetch-category-records")) {
    const first = await fetchAlgoliaPage(config, 0);
    total = first.nbHits;
    rawProducts = [...first.hits];
    for (let page = 1; page < first.nbPages; page += 1) {
      const next = await fetchAlgoliaPage(config, page);
      rawProducts.push(...next.hits);
    }
  }

  if (steps.has("normalize-products")) {
    normalizedProducts = rawProducts.map((product) => normalizeProduct(product, config));
  }

  const payload = {
    scraperId: config.id,
    scraperName: config.name,
    scrapedAt: new Date().toISOString(),
    categoryUrl: config.categoryUrl,
    provider: {
      type: config.provider.type,
      applicationId: config.provider.applicationId,
      indexName: config.provider.indexName,
      facetFilters: config.provider.facetFilters
    },
    total,
    products: normalizedProducts
  };

  let outputPath: string | null = null;
  if (steps.has("write-json")) {
    const filename = applyFilenameTemplate(config.pipeline.output.filenameTemplate, config.id);
    outputPath = resolve(config.pipeline.output.directory, filename);
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, JSON.stringify(payload, null, 2), "utf8");
  }

  return {
    outputPath,
    total,
    payload
  };
}

export function parseSiteScraperConfig(raw: unknown): SiteScraperConfig {
  const compact = compactConfigSchema.safeParse(raw);
  if (compact.success) {
    return configSchema.parse(compileCompactConfig(compact.data));
  }
  return configSchema.parse(raw);
}
