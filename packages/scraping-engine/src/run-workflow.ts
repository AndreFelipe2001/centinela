import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { FlatWorkflowRunner, parseWorkflowDefinition, type FlatRunProfile, WorkflowEngine } from "./workflow-engine.js";

export type WorkflowRunCliOptions = {
  configPath: string;
  flat: boolean;
  concurrency?: number;
  profile: FlatRunProfile;
  outputPath?: string;
};

export function parseWorkflowRunArgs(args: string[]): WorkflowRunCliOptions {
  const configPath = args[0];
  if (!configPath) {
    throw new Error("Usage: npm run workflow:run -- <config-path> [--flat] [--concurrency <n>] [--profile <safe|balanced|aggressive>] [--output <path>]");
  }

  const options: WorkflowRunCliOptions = {
    configPath,
    flat: false,
    profile: "safe"
  };

  for (let index = 1; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--flat") {
      options.flat = true;
      continue;
    }
    if (arg === "--concurrency") {
      const value = Number(args[index + 1]);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error("--concurrency requires a positive integer");
      }
      options.concurrency = value;
      index += 1;
      continue;
    }
    if (arg === "--profile") {
      const value = args[index + 1];
      if (value !== "safe" && value !== "balanced" && value !== "aggressive") {
        throw new Error("--profile must be one of: safe, balanced, aggressive");
      }
      options.profile = value;
      index += 1;
      continue;
    }
    if (arg === "--output") {
      const value = args[index + 1];
      if (!value) {
        throw new Error("--output requires a path");
      }
      options.outputPath = value;
      index += 1;
      continue;
    }
    throw new Error(`Unknown workflow flag: ${arg}`);
  }

  return options;
}

async function main() {
  const startedAt = Date.now();
  const options = parseWorkflowRunArgs(process.argv.slice(2));

  const configPath = resolve(options.configPath);
  const raw = JSON.parse(readFileSync(configPath, "utf8"));
  const workflow = parseWorkflowDefinition(raw);

  if (options.flat) {
    const runner = new FlatWorkflowRunner(workflow, {
      concurrency: options.concurrency,
      profile: options.profile,
      outputPath: options.outputPath
    });
    const result = await runner.run();
    console.log(
      JSON.stringify(
        {
          workflowId: result.workflowId,
          runId: result.runId,
          mode: result.mode,
          totalItems: result.totalItems,
          succeeded: result.succeeded,
          failed: result.failed,
          skipped: result.skipped,
          outputPath: result.outputPath,
          errorSummary: result.errorSummary,
          durationMs: Date.now() - startedAt
        },
        null,
        2
      )
    );
    return;
  }

  const engine = new WorkflowEngine(workflow);
  const result = await engine.run();

  console.log(
    JSON.stringify(
      {
        workflowId: workflow.id,
        runId: result.runId,
        outputFiles: result.outputs.files,
        traces: result.traces.length,
        durationMs: Date.now() - startedAt
      },
      null,
      2
    )
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  }).finally(() => {
    setImmediate(() => {
      process.exit(process.exitCode ?? 0);
    });
  });
}
