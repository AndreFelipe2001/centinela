import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { BasicCrawler, RequestQueue } from "crawlee";
import { chromium } from "playwright";

import type {
  ArtifactReference,
  ExtractionResult,
  JobDefinition,
  SourceDefinition,
  TaskRecord,
  TaskType
} from "../../shared/src/contracts.js";
import { createId, nowIso } from "../../shared/src/platform.js";
import type { ArtifactRepository, DedupeRepository } from "../../shared/src/platform.js";
import type { ProxyDefinition } from "./proxy-manager.js";

export interface ExecutionContext {
  task: TaskRecord;
  job: JobDefinition;
  source: SourceDefinition;
  proxy?: ProxyDefinition;
  artifacts: ArtifactRepository;
  dedupe: DedupeRepository;
}

export interface ExecutionOutput {
  extractionResult: ExtractionResult;
  artifactIds: string[];
}

export interface ExecutionAdapter {
  supports(type: TaskType): boolean;
  execute(context: ExecutionContext): Promise<ExecutionOutput>;
}

export type ExecutionMode = "simulated" | "real";

async function persistArtifact(
  artifacts: ArtifactRepository,
  kind: ArtifactReference["kind"],
  content: string,
  contentType = "text/plain"
): Promise<ArtifactReference> {
  const artifact: ArtifactReference & { content: string; contentType: string } = {
    id: createId("artifact"),
    kind,
    location: `memory://${kind}/${Date.now()}`,
    createdAt: nowIso(),
    content,
    contentType
  };
  await artifacts.create(artifact);
  return artifact;
}

function makeDedupeKey(payload: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export class SimulatedCrawleeExecutor implements ExecutionAdapter {
  supports(type: TaskType): boolean {
    return ["fetch_http", "crawl_site", "extract_page", "download_asset", "post_process"].includes(type);
  }

  async execute(context: ExecutionContext): Promise<ExecutionOutput> {
    const input = context.task.payload.input as Record<string, unknown> | undefined;
    const url = typeof input?.url === "string" ? input.url : context.source.baseUrl ?? "https://example.com";
    const html = `<html><head><title>${context.job.name}</title></head><body data-url="${url}">Simulated Crawlee response</body></html>`;
    const artifact = await persistArtifact(context.artifacts, "html", html);
    const normalizedPayload = {
      executor: "crawlee-simulated",
      jobName: context.job.name,
      url,
      usedProxy: context.proxy?.url ?? null
    };
    const dedupeKeys = [makeDedupeKey(normalizedPayload)];

    for (const key of dedupeKeys) {
      if (!(await context.dedupe.has(key))) {
        await context.dedupe.mark(key, context.task.runId);
      }
    }

    return {
      extractionResult: {
        normalizedPayload,
        validationStatus: "valid",
        dedupeKeys,
        rawArtifactIds: [artifact.id]
      },
      artifactIds: [artifact.id]
    };
  }
}

export class SimulatedPlaywrightExecutor implements ExecutionAdapter {
  supports(type: TaskType): boolean {
    return type === "browser_flow";
  }

  async execute(context: ExecutionContext): Promise<ExecutionOutput> {
    const workflow = context.task.payload.workflow as { steps?: Array<{ id: string; type: string }> } | undefined;
    const steps = workflow?.steps ?? [];
    const screenshot = await persistArtifact(
      context.artifacts,
      "screenshot",
      JSON.stringify({
        steps: steps.map((step) => step.type),
        proxy: context.proxy?.url ?? null
      })
    );
    const normalizedPayload = {
      executor: "playwright-simulated",
      stepCount: steps.length,
      stepTypes: steps.map((step) => step.type)
    };
    const dedupeKeys = [makeDedupeKey(normalizedPayload)];

    for (const key of dedupeKeys) {
      if (!(await context.dedupe.has(key))) {
        await context.dedupe.mark(key, context.task.runId);
      }
    }

    return {
      extractionResult: {
        normalizedPayload,
        validationStatus: "valid",
        dedupeKeys,
        rawArtifactIds: [screenshot.id]
      },
      artifactIds: [screenshot.id]
    };
  }
}

export class ExecutorRegistry {
  constructor(private readonly adapters: ExecutionAdapter[]) {}

  get(type: TaskType): ExecutionAdapter {
    const adapter = this.adapters.find((item) => item.supports(type));
    if (!adapter) {
      throw new Error(`No executor registered for task type ${type}`);
    }
    return adapter;
  }
}

export class RealCrawleeExecutor implements ExecutionAdapter {
  supports(type: TaskType): boolean {
    return ["fetch_http", "crawl_site", "extract_page", "download_asset", "post_process"].includes(type);
  }

  async execute(context: ExecutionContext): Promise<ExecutionOutput> {
    const input = context.task.payload.input as Record<string, unknown> | undefined;
    const targetUrl = typeof input?.url === "string" ? input.url : context.source.baseUrl;
    if (!targetUrl) {
      throw new Error("RealCrawleeExecutor requires input.url or source.baseUrl");
    }

    const queue = await RequestQueue.open(`queue-${context.task.id}`);
    await queue.addRequest({ url: targetUrl });

    let pageTitle = "";
    let bodyText = "";
    let finalUrl = targetUrl;
    let htmlSnapshot = "";

    const crawler = new BasicCrawler({
      requestQueue: queue,
      maxRequestsPerCrawl: 1,
      async requestHandler({ request }) {
        const response = await fetch(request.url);
        const html = await response.text();
        htmlSnapshot = html;
        const titleMatch = html.match(/<title>(.*?)<\/title>/i);
        pageTitle = titleMatch?.[1] ?? "";
        bodyText = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 5000);
        finalUrl = request.loadedUrl ?? request.url;
      }
    });

    await crawler.run();
    const htmlArtifact = await persistArtifact(
      context.artifacts,
      "html",
      htmlSnapshot || `<html><body>${bodyText}</body></html>`,
      "text/html"
    );

    const normalizedPayload = {
      executor: "crawlee-real",
      url: finalUrl,
      title: pageTitle,
      excerpt: bodyText.slice(0, 500),
      usedProxy: context.proxy?.url ?? null
    };
    const dedupeKeys = [makeDedupeKey(normalizedPayload)];

    for (const key of dedupeKeys) {
      if (!(await context.dedupe.has(key))) {
        await context.dedupe.mark(key, context.task.runId);
      }
    }

    return {
      extractionResult: {
        normalizedPayload,
        validationStatus: "valid",
        dedupeKeys,
        rawArtifactIds: [htmlArtifact.id]
      },
      artifactIds: [htmlArtifact.id]
    };
  }
}

type WorkflowStep = {
  id: string;
  type: string;
  config?: Record<string, unknown>;
};

async function runWorkflowStep(page: import("playwright").Page, step: WorkflowStep): Promise<Record<string, unknown> | undefined> {
  const config = step.config ?? {};

  switch (step.type) {
    case "navigate": {
      const url = typeof config.url === "string" ? config.url : undefined;
      if (!url) {
        throw new Error(`Workflow step ${step.id} requires config.url`);
      }
      await page.goto(url, { waitUntil: "domcontentloaded" });
      return { navigatedTo: url };
    }
    case "click": {
      const selector = typeof config.selector === "string" ? config.selector : undefined;
      if (!selector) {
        throw new Error(`Workflow step ${step.id} requires config.selector`);
      }
      await Promise.allSettled([
        page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 3000 }),
        page.click(selector)
      ]);
      return { clicked: selector };
    }
    case "wait": {
      const milliseconds = typeof config.ms === "number" ? config.ms : 500;
      await sleep(milliseconds);
      return { waitedMs: milliseconds };
    }
    case "extract": {
      const selector = typeof config.selector === "string" ? config.selector : "body";
      const text = await page.locator(selector).first().textContent({ timeout: 5000 });
      return { selector, text: text?.trim() ?? "" };
    }
    case "submit_form": {
      const selector = typeof config.selector === "string" ? config.selector : undefined;
      if (!selector) {
        throw new Error(`Workflow step ${step.id} requires config.selector`);
      }
      await page.locator(selector).press("Enter");
      return { submitted: selector };
    }
    default:
      return { skipped: step.type };
  }
}

export class RealPlaywrightExecutor implements ExecutionAdapter {
  supports(type: TaskType): boolean {
    return type === "browser_flow";
  }

  async execute(context: ExecutionContext): Promise<ExecutionOutput> {
    const workflow = context.task.payload.workflow as { steps?: WorkflowStep[] } | undefined;
    const steps = workflow?.steps ?? [];

    if (steps.length === 0) {
      throw new Error("RealPlaywrightExecutor requires at least one workflow step");
    }

    let browser: import("playwright").Browser | undefined;
    try {
      browser = await chromium.launch({ headless: true });
    } catch (error) {
      throw new Error(
        `Playwright browser launch failed. Install Chromium with "npx playwright install chromium". ${error instanceof Error ? error.message : String(error)}`
      );
    }

    try {
      const contextOptions = context.proxy?.url
        ? {
            proxy: {
              server: context.proxy.url
            }
          }
        : {};
      const browserContext = await browser.newContext(contextOptions);
      const page = await browserContext.newPage();
      const stepResults: Array<Record<string, unknown> | undefined> = [];

      for (const step of steps) {
        stepResults.push(await runWorkflowStep(page, step));
      }

      const screenshotBuffer = await page.screenshot({ fullPage: true, type: "png" });
      const screenshotArtifact = await persistArtifact(
        context.artifacts,
        "screenshot",
        screenshotBuffer.toString("base64"),
        "image/png"
      );

      const normalizedPayload = {
        executor: "playwright-real",
        finalUrl: page.url(),
        title: await page.title(),
        stepCount: steps.length,
        stepResults
      };
      const dedupeKeys = [makeDedupeKey(normalizedPayload)];

      for (const key of dedupeKeys) {
        if (!(await context.dedupe.has(key))) {
          await context.dedupe.mark(key, context.task.runId);
        }
      }

      await browserContext.close();

      return {
        extractionResult: {
          normalizedPayload,
          validationStatus: "valid",
          dedupeKeys,
          rawArtifactIds: [screenshotArtifact.id]
        },
        artifactIds: [screenshotArtifact.id]
      };
    } finally {
      await browser?.close();
    }
  }
}

export function createExecutorRegistry(mode: ExecutionMode): ExecutorRegistry {
  if (mode === "real") {
    return new ExecutorRegistry([new RealCrawleeExecutor(), new RealPlaywrightExecutor()]);
  }

  return new ExecutorRegistry([new SimulatedCrawleeExecutor(), new SimulatedPlaywrightExecutor()]);
}
