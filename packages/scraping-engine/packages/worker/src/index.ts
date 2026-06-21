import { readPlatformConfig } from "../../infrastructure/src/config.js";
import { createPlatformContextFromConfig } from "../../infrastructure/src/context.js";
import { createExecutorRegistry } from "./executors.js";
import { ProxyManager } from "./proxy-manager.js";
import { WorkerRuntime } from "./worker.js";

const config = readPlatformConfig();
const context = await createPlatformContextFromConfig(config);
const worker = new WorkerRuntime(
  context,
  process.env.WORKER_ID ?? "worker-local-1",
  createExecutorRegistry(config.executionMode),
  new ProxyManager([
    {
      id: "proxy-local-1",
      providerGroup: "default",
      url: "http://localhost:8080",
      healthScore: 100
    }
  ])
);

worker.start();
console.log(`worker started with executionMode=${config.executionMode}`);
