import { describe, expect, it } from "vitest";

import { createControlPlaneApp } from "../packages/control-plane/src/app.js";
import { createInMemoryPlatformContext } from "../packages/control-plane/src/store/in-memory.js";
import { ExecutorRegistry, SimulatedCrawleeExecutor, SimulatedPlaywrightExecutor } from "../packages/worker/src/executors.js";
import { ProxyManager } from "../packages/worker/src/proxy-manager.js";
import { WorkerRuntime } from "../packages/worker/src/worker.js";

describe("advanced scraping platform", () => {
  it("dispatches and completes a manual browser workflow run", async () => {
    const context = createInMemoryPlatformContext();
    const worker = new WorkerRuntime(
      context,
      "worker-test-1",
      new ExecutorRegistry([new SimulatedCrawleeExecutor(), new SimulatedPlaywrightExecutor()]),
      new ProxyManager([
        {
          id: "proxy-test-1",
          providerGroup: "default",
          url: "http://proxy.test",
          healthScore: 100
        }
      ])
    );
    const stopWorker = worker.start();
    const { app } = createControlPlaneApp(context);

    const sourceResponse = await app.inject({
      method: "POST",
      url: "/sources",
      payload: {
        type: "browser",
        name: "Example source",
        baseUrl: "https://example.com",
        authMode: "none",
        extractionProfile: "default",
        proxyPolicy: {
          providerGroup: "default",
          geography: "US",
          stickiness: "job",
          rotationStrategy: "health_weighted",
          anonymity: "high",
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
        name: "Collect prices",
        triggerType: "manual",
        executionMode: "browser_flow",
        inputSchema: {},
        outputSchema: {},
        retryPolicy: {
          maxAttempts: 2,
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
            { id: "step-1", type: "navigate", config: { url: "https://example.com" } },
            { id: "step-2", type: "extract", config: { selector: "title" } }
          ]
        }
      }
    });
    const job = jobResponse.json();

    const runResponse = await app.inject({
      method: "POST",
      url: "/runs/manual",
      payload: {
        jobId: job.id,
        inputPayload: {
          url: "https://example.com/products/1"
        }
      }
    });

    expect(runResponse.statusCode).toBe(202);

    await new Promise((resolve) => setTimeout(resolve, 25));

    const runsResponse = await app.inject({ method: "GET", url: "/runs" });
    const tasksResponse = await app.inject({ method: "GET", url: "/tasks" });
    const artifactsResponse = await app.inject({ method: "GET", url: "/artifacts" });

    const runs = runsResponse.json();
    const tasks = tasksResponse.json();
    const artifacts = artifactsResponse.json();

    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe("succeeded");
    expect(runs[0].assignedWorker).toBe("worker-test-1");
    expect(runs[0].extractionResult.normalizedPayload.executor).toBe("playwright-simulated");
    expect(tasks[0].status).toBe("succeeded");
    expect(artifacts).toHaveLength(1);

    stopWorker();
    await app.close();
  });
});
