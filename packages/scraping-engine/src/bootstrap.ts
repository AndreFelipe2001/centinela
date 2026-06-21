import { createControlPlaneApp } from "../packages/control-plane/src/app.js";
import { readPlatformConfig } from "../packages/infrastructure/src/config.js";
import { createPlatformContextFromConfig } from "../packages/infrastructure/src/context.js";
import { createExecutorRegistry } from "../packages/worker/src/executors.js";
import { ProxyManager } from "../packages/worker/src/proxy-manager.js";
import { WorkerRuntime } from "../packages/worker/src/worker.js";

export async function bootstrapPlatform() {
  const config = readPlatformConfig();
  const context = await createPlatformContextFromConfig(config);

  const worker = new WorkerRuntime(
    context,
    process.env.WORKER_ID ?? "worker-local-1",
    createExecutorRegistry(config.executionMode),
    new ProxyManager([
      {
        id: "proxy-dev-1",
        providerGroup: "default",
        url: "http://dev-proxy-1.local",
        healthScore: 100
      },
      {
        id: "proxy-dev-2",
        providerGroup: "default",
        url: "http://dev-proxy-2.local",
        healthScore: 90
      }
    ])
  );

  worker.start();

  const { app } = createControlPlaneApp(context);
  return { app, context, config };
}
