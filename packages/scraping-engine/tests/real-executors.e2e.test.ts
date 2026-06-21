import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createControlPlaneApp } from "../packages/control-plane/src/app.js";
import { createInMemoryPlatformContext } from "../packages/control-plane/src/store/in-memory.js";
import { RealCrawleeExecutor, RealPlaywrightExecutor, ExecutorRegistry } from "../packages/worker/src/executors.js";
import { ProxyManager } from "../packages/worker/src/proxy-manager.js";
import { WorkerRuntime } from "../packages/worker/src/worker.js";
import { startLocalTarget } from "./helpers/local-target.js";

type TestRunRecord = {
  status: string;
  errorMessage?: string;
  extractionResult?: {
    normalizedPayload: Record<string, unknown>;
  };
};

async function waitForRunCompletion(
  app: ReturnType<typeof createControlPlaneApp>["app"],
  timeoutMs = 5000
): Promise<TestRunRecord[]> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const runs = (await app.inject({ method: "GET", url: "/runs" })).json() as TestRunRecord[];
    if (runs.length > 0 && ["succeeded", "failed", "timed_out", "cancelled"].includes(runs[0].status)) {
      return runs;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Run did not reach a terminal state within timeout");
}

describe("real executors e2e", () => {
  let target: Awaited<ReturnType<typeof startLocalTarget>>;

  beforeAll(async () => {
    target = await startLocalTarget();
  });

  afterAll(async () => {
    await target.app.close();
  });

  it("runs a real Crawlee extraction against a local page", async () => {
    const context = createInMemoryPlatformContext();
    const worker = new WorkerRuntime(
      context,
      "worker-real-crawlee",
      new ExecutorRegistry([new RealCrawleeExecutor()]),
      new ProxyManager([])
    );
    const stopWorker = worker.start();
    const { app } = createControlPlaneApp(context);

    const sourceResponse = await app.inject({
      method: "POST",
      url: "/sources",
      payload: {
        type: "http",
        name: "Local source",
        baseUrl: target.baseUrl,
        authMode: "none",
        extractionProfile: "default",
        proxyPolicy: {
          providerGroup: "default",
          stickiness: "none",
          rotationStrategy: "health_weighted",
          anonymity: "standard",
          fallbackOrder: []
        },
        constraints: {}
      }
    });
    const source = sourceResponse.json();

    const jobResponse = await app.inject({
      method: "POST",
      url: "/jobs",
      payload: {
        sourceId: source.id,
        name: "Local Crawlee Job",
        triggerType: "manual",
        executionMode: "extract_page",
        inputSchema: {},
        outputSchema: {},
        retryPolicy: {
          maxAttempts: 1,
          baseDelayMs: 10
        },
        timeoutMs: 5000,
        concurrencyPolicy: {
          maxGlobal: 10,
          maxPerDomain: 2,
          maxPerWorker: 1
        },
        priority: 50
      }
    });
    const job = jobResponse.json();

    await app.inject({
      method: "POST",
      url: "/runs/manual",
      payload: {
        jobId: job.id,
        inputPayload: {
          url: `${target.baseUrl}/details`
        }
      }
    });

    const runs = await waitForRunCompletion(app);
    const artifacts = (await app.inject({ method: "GET", url: "/artifacts" })).json();

    const run = runs[0];
    expect(run).toBeDefined();
    expect(run!.status).toBe("succeeded");
    expect(run!.extractionResult?.normalizedPayload.executor).toBe("crawlee-real");
    expect(run!.extractionResult?.normalizedPayload.title).toBe("Details Page");
    expect(artifacts[0].kind).toBe("html");

    stopWorker();
    await app.close();
  });

  const maybeIt = process.env.RUN_FLAKY_PLAYWRIGHT_REAL === "1" ? it : it.skip;

  maybeIt("runs a real Playwright workflow against a local page when Chromium is available", async () => {
    const context = createInMemoryPlatformContext();
    const worker = new WorkerRuntime(
      context,
      "worker-real-playwright",
      new ExecutorRegistry([new RealPlaywrightExecutor()]),
      new ProxyManager([])
    );
    const stopWorker = worker.start();
    const { app } = createControlPlaneApp(context);

    const sourceResponse = await app.inject({
      method: "POST",
      url: "/sources",
      payload: {
        type: "browser",
        name: "Local browser source",
        baseUrl: target.baseUrl,
        authMode: "none",
        extractionProfile: "default",
        proxyPolicy: {
          providerGroup: "default",
          stickiness: "none",
          rotationStrategy: "health_weighted",
          anonymity: "standard",
          fallbackOrder: []
        },
        constraints: {}
      }
    });
    const source = sourceResponse.json();

    const jobResponse = await app.inject({
      method: "POST",
      url: "/jobs",
      payload: {
        sourceId: source.id,
        name: "Local Playwright Job",
        triggerType: "manual",
        executionMode: "browser_flow",
        inputSchema: {},
        outputSchema: {},
        retryPolicy: {
          maxAttempts: 1,
          baseDelayMs: 10
        },
        timeoutMs: 5000,
        concurrencyPolicy: {
          maxGlobal: 10,
          maxPerDomain: 2,
          maxPerWorker: 1
        },
        priority: 75,
        workflow: {
          steps: [
            { id: "step-1", type: "navigate", config: { url: `${target.baseUrl}/` } },
            { id: "step-2", type: "click", config: { selector: "#details-link" } },
            { id: "step-3", type: "extract", config: { selector: "#page-title" } }
          ]
        }
      }
    });
    const job = jobResponse.json();

    await app.inject({
      method: "POST",
      url: "/runs/manual",
      payload: {
        jobId: job.id,
        inputPayload: {}
      }
    });

    const runs = await waitForRunCompletion(app, 25000);

    const run = runs[0];
    expect(run).toBeDefined();

    if (run!.status === "failed") {
      expect(String(run!.errorMessage)).toContain("npx playwright install chromium");
    } else {
      expect(run!.status).toBe("succeeded");
      expect(run!.extractionResult?.normalizedPayload.executor).toBe("playwright-real");
      expect(run!.extractionResult?.normalizedPayload.title).toBe("Details Page");
    }

    stopWorker();
    await app.close();
  }, 30000);
});
