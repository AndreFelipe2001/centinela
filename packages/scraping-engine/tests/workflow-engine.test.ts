import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { read, utils } from "xlsx";

import {
  FlatWorkflowRunner,
  WorkflowEngine,
  flattenWorkflowDefinition,
  interpolateTemplate,
  parseWorkflowDefinition,
  resolveVariableReference
} from "../src/workflow-engine.js";
import { parseWorkflowRunArgs } from "../src/run-workflow.js";
import { startLocalTarget } from "./helpers/local-target.js";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const localSamaiWorkflowPath = fileURLToPath(new URL("../configs/workflows/local-samai-demo.json", import.meta.url));
const samaiCompactWorkflowPath = fileURLToPath(new URL("../configs/workflows/samai-compact-template.json", import.meta.url));

describe("workflow engine", () => {
  let target: Awaited<ReturnType<typeof startLocalTarget>>;

  beforeAll(async () => {
    target = await startLocalTarget();
  });

  afterAll(async () => {
    await target.app.close();
  });

  it("resolves variables and templates", () => {
    const workflow = parseWorkflowDefinition({
      id: "vars",
      name: "Vars",
      startNodeId: "n1",
      variables: {
        guid: "ABC",
        textos: { v1: "X", v2: "Y" }
      },
      nodes: [
        {
          id: "n1",
          type: "wait",
          label: "Wait",
          config: { ms: 1 }
        }
      ]
    });

    const context = {
      runId: "run_1",
      workflow,
      variables: workflow.variables,
      traces: [],
      outputs: { files: [] },
      outputDirectory: "artifacts"
    };

    expect(resolveVariableReference("guid", context)).toBe("ABC");
    expect(resolveVariableReference("textos.v1", context)).toBe("X");
    expect(interpolateTemplate("{{textos.v1}}{{textos.v2}}-{{guid}}", context)).toBe("XY-ABC");
  });

  it("executes a local SAMAI-style workflow and exports xlsx", async () => {
    const outputDirectory = join(packageRoot, "artifacts", "test-workflow");
    rmSync(outputDirectory, { recursive: true, force: true });

    const raw = JSON.parse(readFileSync(localSamaiWorkflowPath, "utf8")) as Record<string, unknown>;
    raw.nodes = (raw.nodes as Array<Record<string, unknown>>).map((node) => {
      if (node.id !== "node-multilink") {
        return node;
      }
      return {
        ...node,
        config: {
          ...(node.config as Record<string, unknown>),
          config: {
            ...((node.config as Record<string, unknown>).config as Record<string, unknown>),
            template: `${target.baseUrl}/samai?guid={{guid}}`
          }
        }
      };
    });
    raw.output = { directory: outputDirectory };

    const workflow = parseWorkflowDefinition(raw);
    const engine = new WorkflowEngine(workflow);
    const result = await engine.run();

    expect(result.traces.some((trace) => trace.nodeId === "node-loop" && trace.status === "succeeded")).toBe(true);
    expect(Array.isArray(result.variables.datosRadicados)).toBe(true);
    expect((result.variables.datosRadicados as unknown[])).toHaveLength(2);

    const outputPath = result.outputs.files[0];
    expect(outputPath).toBeDefined();
    expect(existsSync(outputPath)).toBe(true);

    const workbook = read(readFileSync(outputPath), { type: "buffer" });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = utils.sheet_to_json<Record<string, unknown>>(worksheet);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.Radicado).toBe("110013336031202500116001100133");
    expect(rows[1]?.Ponente).toBe("Dr. Dos");
  }, 30000);

  it("parses compact syntax and compiles it into a runnable workflow", async () => {
    const raw = JSON.parse(readFileSync(samaiCompactWorkflowPath, "utf8")) as Record<string, unknown>;
    const parsed = parseWorkflowDefinition(raw);
    expect(parsed.startNodeId).toBeTruthy();
    expect(parsed.nodes.length).toBeGreaterThan(0);
    expect(parsed.edges.length).toBeGreaterThan(0);
    expect(parsed.nodes.some((node) => node.type === "loop")).toBe(true);
    expect(parsed.nodes.some((node) => node.type === "export-file")).toBe(true);
    expect(parsed.nodes.at(-1)?.type).toBe("export-file");
  });

  it("executes compact make + each + export flows without cycling back to make", async () => {
    const outputDirectory = join(process.cwd(), "artifacts", "test-compact-graph");
    rmSync(outputDirectory, { recursive: true, force: true });

    const workflow = parseWorkflowDefinition({
      id: "compact-graph-local",
      name: "Compact Graph Local",
      out: outputDirectory,
      vars: {},
      steps: [
        {
          make: "items",
          from: "template",
          template: "item-{{id}}",
          param: "id",
          values: ["A1", "B2"]
        },
        {
          each: "items",
          as: "itemActual",
          index: "itemIndex",
          do: [
            {
              wait: 1
            }
          ]
        },
        {
          export: "items",
          as: "json",
          file: "compact-graph-{{__runId}}",
          out: "archivoSalida"
        }
      ]
    });

    const engine = new WorkflowEngine(workflow);
    const result = await engine.run();

    expect(result.traces.filter((trace) => trace.nodeType === "loop")).toHaveLength(1);
    expect(result.traces.filter((trace) => trace.nodeType === "multi-link")).toHaveLength(1);
    expect(Array.isArray(result.variables.items)).toBe(true);
    expect((result.variables.items as unknown[])).toHaveLength(2);
    expect(result.outputs.files).toHaveLength(1);
  });

  it("supports compact auto-detected select and download flows", async () => {
    const outputDirectory = join(process.cwd(), "artifacts", "test-contraloria");
    rmSync(outputDirectory, { recursive: true, force: true });

    const workflow = parseWorkflowDefinition({
      id: "contraloria-compact-test",
      name: "Contraloria Compact Test",
      out: outputDirectory,
      steps: [
        { open: `${target.baseUrl}/contraloria`, wait: "load" },
        { select: "#ddlTipoDocumento", value: "CC" },
        { type: "#txtNumeroDocumento", value: "1193511348" },
        {
          download: "pdf",
          trigger: "input[type=\"submit\"][name=\"ctl00\\$MainContent\\$btnBuscar\"]",
          file: "certificado-{{__runId}}.pdf",
          timeout: 10000,
          actionTimeout: 10000
        }
      ]
    });

    const engine = new WorkflowEngine(workflow);
    const result = await engine.run();

    expect(result.variables.pdf).toBeTruthy();
    const outputPath = String(result.variables.pdf);
    expect(existsSync(outputPath)).toBe(true);
    expect(outputPath.endsWith(".pdf")).toBe(true);
    expect(result.traces.some((trace) => trace.nodeType === "select" && trace.status === "succeeded")).toBe(true);
    expect(result.traces.some((trace) => trace.nodeType === "download-file" && trace.status === "succeeded")).toBe(true);
  }, 30000);

  it("exports json from a single object variable", async () => {
    const outputDirectory = join(process.cwd(), "artifacts", "test-json");
    rmSync(outputDirectory, { recursive: true, force: true });

    const workflow = parseWorkflowDefinition({
      id: "json-export",
      name: "JSON Export",
      startNodeId: "export",
      variables: {
        payload: { hello: "world" }
      },
      nodes: [
        {
          id: "export",
          type: "export-file",
          label: "Export",
          config: {
            dataVariable: "payload",
            format: "json",
            filename: "json-export-{{__runId}}",
            outputVariable: "jsonPath"
          }
        }
      ],
      output: { directory: outputDirectory }
    });

    const engine = new WorkflowEngine(workflow);
    const result = await engine.run();
    const outputPath = result.outputs.files[0];
    expect(existsSync(outputPath)).toBe(true);
    const data = JSON.parse(readFileSync(outputPath, "utf8")) as Record<string, unknown>;
    expect(data.hello).toBe("world");
  });

  it("parses workflow CLI flat flags", () => {
    const options = parseWorkflowRunArgs([
      "configs/workflows/local-samai-demo.json",
      "--flat",
      "--concurrency",
      "5",
      "--profile",
      "balanced",
      "--output",
      "artifacts/custom.json"
    ]);

    expect(options.flat).toBe(true);
    expect(options.concurrency).toBe(5);
    expect(options.profile).toBe("balanced");
    expect(options.outputPath).toBe("artifacts/custom.json");
  });

  it("flattens a local SAMAI-style workflow and exports a single aggregated file", async () => {
    const outputDirectory = join(packageRoot, "artifacts", "test-flat-workflow");
    rmSync(outputDirectory, { recursive: true, force: true });

    const raw = JSON.parse(readFileSync(localSamaiWorkflowPath, "utf8")) as Record<string, unknown>;
    raw.nodes = (raw.nodes as Array<Record<string, unknown>>).map((node) => {
      if (node.id !== "node-multilink") {
        return node;
      }
      return {
        ...node,
        config: {
          ...(node.config as Record<string, unknown>),
          config: {
            ...((node.config as Record<string, unknown>).config as Record<string, unknown>),
            template: `${target.baseUrl}/samai?guid={{guid}}`
          }
        }
      };
    });
    raw.output = { directory: outputDirectory };

    const workflow = parseWorkflowDefinition(raw);
    const flattened = flattenWorkflowDefinition(workflow);
    expect(flattened.items).toHaveLength(2);

    const runner = new FlatWorkflowRunner(workflow, { concurrency: 2, profile: "safe" });
    const result = await runner.run();

    expect(result.mode).toBe("flat");
    expect(result.totalItems).toBe(2);
    expect(result.succeeded).toBe(2);
    expect(result.failed).toBe(0);
    expect(existsSync(result.outputPath)).toBe(true);

    const workbook = read(readFileSync(result.outputPath), { type: "buffer" });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = utils.sheet_to_json<Record<string, unknown>>(worksheet);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.Radicado).toBe("110013336031202500116001100133");
    expect(rows[1]?.Ponente).toBe("Dr. Dos");
  }, 30000);

  it("fails flat mode clearly for non-flattenable workflows", () => {
    const workflow = parseWorkflowDefinition({
      id: "non-flat",
      name: "Non Flat",
      startNodeId: "n1",
      variables: {},
      nodes: [
        {
          id: "n1",
          type: "wait",
          label: "Wait",
          config: { ms: 1 }
        }
      ]
    });

    expect(() => flattenWorkflowDefinition(workflow)).toThrow(/multi-link \+ loop/);
  });
});
