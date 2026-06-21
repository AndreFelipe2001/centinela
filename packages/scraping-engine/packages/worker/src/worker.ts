import type { JobDefinition, SourceDefinition, TaskRecord } from "../../shared/src/contracts.js";
import type { PlatformContext } from "../../shared/src/platform.js";
import { nowIso } from "../../shared/src/platform.js";
import { ExecutorRegistry } from "./executors.js";
import { ProxyManager } from "./proxy-manager.js";

export class WorkerRuntime {
  constructor(
    private readonly context: PlatformContext,
    private readonly workerId: string,
    private readonly executors: ExecutorRegistry,
    private readonly proxyManager: ProxyManager
  ) {}

  start(): () => void {
    return this.context.broker.subscribe("taskReady", async ({ taskId }) => {
      await this.processTask(taskId);
    });
  }

  async processTask(taskId: string): Promise<void> {
    const task = await this.context.tasks.get(taskId);
    if (!task || task.status !== "pending") {
      return;
    }

    const now = nowIso();
    task.status = "leased";
    task.workerId = this.workerId;
    task.leasedUntil = new Date(Date.now() + 30_000).toISOString();
    task.updatedAt = now;
    await this.context.tasks.update(task);

    const run = await this.context.runs.get(task.runId);
    if (!run) {
      return;
    }

    run.status = "running";
    run.assignedWorker = this.workerId;
    run.updatedAt = now;
    await this.context.runs.update(run);

    task.status = "running";
    task.attempts += 1;
    task.updatedAt = nowIso();
    await this.context.tasks.update(task);

    try {
      const job = task.payload.job as JobDefinition;
      const source = task.payload.source as SourceDefinition;
      const proxy = this.proxyManager.choose(source.proxyPolicy);
      const executor = this.executors.get(task.type);
      const output = await executor.execute({
        task,
        job,
        source,
        proxy,
        artifacts: this.context.artifacts,
        dedupe: this.context.dedupe
      });

      task.status = "succeeded";
      task.updatedAt = nowIso();
      await this.context.tasks.update(task);

      run.status = "succeeded";
      run.attemptCount = task.attempts;
      run.artifactIds = output.artifactIds;
      run.extractionResult = output.extractionResult;
      run.updatedAt = nowIso();
      await this.context.runs.update(run);

      if (proxy) {
        this.proxyManager.improve(proxy.id);
      }
    } catch (error) {
      await this.handleFailure(task, run, error);
    }
  }

  private async handleFailure(task: TaskRecord, run: NonNullable<Awaited<ReturnType<PlatformContext["runs"]["get"]>>>, error: unknown) {
    const reason = error instanceof Error ? error.message : "Unknown worker failure";
    const source = task.payload.source as SourceDefinition | undefined;
    const proxy = source ? this.proxyManager.choose(source.proxyPolicy) : undefined;
    if (proxy) {
      this.proxyManager.degrade(proxy.id);
    }

    if (task.attempts < task.maxAttempts) {
      task.status = "pending";
      task.updatedAt = nowIso();
      await this.context.tasks.update(task);
      run.status = "pending";
      run.errorMessage = reason;
      run.updatedAt = nowIso();
      await this.context.runs.update(run);
      await this.context.broker.publish("taskReady", { taskId: task.id });
      return;
    }

    task.status = "failed";
    task.updatedAt = nowIso();
    await this.context.tasks.update(task);
    run.status = "failed";
    run.errorMessage = reason;
    run.updatedAt = nowIso();
    await this.context.runs.update(run);
  }
}
