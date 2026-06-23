import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { chromium, type Browser, type BrowserContext, type Download, type Frame, type FrameLocator, type Page } from "playwright";
import { z } from "zod";
import { buildExportWorkbookBuffer, normalizeRows } from "./export-utils";

const interpolationPattern = /\{\{\s*([^}]+)\s*\}\}/g;

const transformDefinitionSchema = z.object({
  function: z.enum(["trim", "removeWhitespace", "normalizeSpaces", "removeHtml"]),
  params: z.record(z.string(), z.unknown()).optional()
});

const transformContainerSchema = z.object({
  transforms: z.array(transformDefinitionSchema).default([]),
  onError: z.enum(["skip", "throw"]).default("skip")
});

const extractFieldSchema = z.object({
  name: z.string(),
  selector: z.string(),
  required: z.boolean().default(false),
  default: z.string().optional(),
  transforms: transformContainerSchema.optional()
});

const commonNodeSchema = z.object({
  id: z.string(),
  label: z.string(),
  position: z
    .object({
      x: z.number(),
      y: z.number()
    })
    .optional()
});

const multiLinkNodeSchema = commonNodeSchema.extend({
  type: z.literal("multi-link"),
  config: z.object({
    config: z.object({
      mode: z.literal("template"),
      template: z.string(),
      parameterName: z.string(),
      parameters: z.array(z.string())
    }),
    outputVariable: z.string()
  })
});

const loopNodeSchema = commonNodeSchema.extend({
  type: z.literal("loop"),
  config: z.object({
    dataVariable: z.string(),
    itemVariable: z.string(),
    indexVariable: z.string()
  })
});

const openUrlNodeSchema = commonNodeSchema.extend({
  type: z.literal("open-url"),
  config: z.object({
    url: z.string(),
    waitUntil: z.enum(["load", "domcontentloaded", "networkidle", "commit"]).default("domcontentloaded"),
    timeout: z.number().int().positive().default(30000)
  })
});

const advancedExtractNodeSchema = commonNodeSchema.extend({
  type: z.literal("advanced-extract"),
  config: z.object({
    mode: z.literal("single").default("single"),
    outputVariable: z.string(),
    outputMode: z.enum(["replace", "append"]).default("replace"),
    appendToVariable: z.string().optional(),
    timeout: z.number().int().positive().default(10000),
    onError: z.enum(["skip", "partial", "throw"]).default("throw"),
    fields: z.array(extractFieldSchema),
    baseSelector: z.string().default(""),
    iframeSelector: z.string().default("")
  })
});

const waitNodeSchema = commonNodeSchema.extend({
  type: z.literal("wait"),
  config: z.object({
    ms: z.union([z.string(), z.number()])
  })
});

const typeNodeSchema = commonNodeSchema.extend({
  type: z.literal("type"),
  config: z.object({
    selector: z.string(),
    text: z.string(),
    clearFirst: z.boolean().default(false),
    pressEnter: z.boolean().default(false),
    delay: z.number().int().min(0).default(0),
    iframeSelector: z.string().default(""),
    timeout: z.number().int().positive().default(15000)
  })
});

const clickNodeSchema = commonNodeSchema.extend({
  type: z.literal("click"),
  config: z.object({
    selector: z.string(),
    waitAfter: z.string().default(""),
    scrollIntoView: z.boolean().default(false),
    iframeSelector: z.string().default(""),
    timeout: z.number().int().positive().default(15000)
  })
});

const selectNodeSchema = commonNodeSchema.extend({
  type: z.literal("select"),
  config: z.object({
    selector: z.string(),
    value: z.string().default(""),
    text: z.string().default(""),
    index: z.number().int().min(0).optional(),
    waitAfter: z.string().default(""),
    iframeSelector: z.string().default(""),
    timeout: z.number().int().positive().default(15000)
  })
});

const downloadFileNodeSchema = commonNodeSchema.extend({
  type: z.literal("download-file"),
  config: z.object({
    outputVariable: z.string(),
    triggerSelector: z.string().default(""),
    customFilename: z.string().default(""),
    timeout: z.number().int().positive().default(30000),
    scrollIntoView: z.boolean().default(false),
    iframeSelector: z.string().default(""),
    actionTimeout: z.number().int().positive().default(15000)
  })
});

const exportFileOptionsSchema = z.object({
  persist: z.object({
    enabled: z.boolean().default(false),
    compareBy: z.array(z.string()).default([])
  }).default({ enabled: false, compareBy: [] }),
  download: z.object({
    source: z.enum(["file", "database"]).default("file")
  }).default({ source: "file" }),
  cleanup: z.object({
    deleteFileAfterRun: z.enum(["never", "when_persisted_or_emailed"]).default("never")
  }).default({ deleteFileAfterRun: "never" }),
  diff: z.object({
    enabled: z.boolean().default(false),
    statusColumn: z.string().default("Estado registro"),
    highlightUpdatedCells: z.boolean().default(false)
  }).default({ enabled: false, statusColumn: "Estado registro", highlightUpdatedCells: false })
}).default({
  persist: { enabled: false, compareBy: [] },
  download: { source: "file" },
  cleanup: { deleteFileAfterRun: "never" },
  diff: { enabled: false, statusColumn: "Estado registro", highlightUpdatedCells: false }
});

const exportFileNodeSchema = commonNodeSchema.extend({
  type: z.literal("export-file"),
  config: z.object({
    dataVariable: z.string(),
    format: z.enum(["json", "xlsx"]),
    filename: z.string(),
    outputVariable: z.string().optional(),
    options: exportFileOptionsSchema
  })
});

const emailAttachmentsSchema = z.object({
  exports: z.enum(["none", "last", "all"]).default("none"),
  paths: z.array(z.string()).default([])
});

const emailNodeConfigSchema = z
  .object({
    toResourceIds: z.array(z.string()).default([]),
    to: z.array(z.string()).default([]),
    cc: z.array(z.string()).default([]),
    bcc: z.array(z.string()).default([]),
    subject: z.string(),
    text: z.string().optional(),
    html: z.string().optional(),
    attachments: emailAttachmentsSchema.default({ exports: "none", paths: [] }),
    retryAttempts: z.number().int().min(0).max(10).default(0),
    onError: z.enum(["fail", "continue"]).default("fail")
  })
  .superRefine((value, ctx) => {
    const hasText = Boolean(value.text?.trim());
    const hasHtml = Boolean(value.html?.trim());

    if (!hasText && !hasHtml) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Email step requires text or html content.",
        path: ["text"]
      });
    }
  });

const sendEmailNodeSchema = commonNodeSchema.extend({
  type: z.literal("send-email"),
  config: emailNodeConfigSchema
});

const compactFieldSchema: z.ZodType<
  | string
  | {
      selector: string;
      required?: boolean;
      default?: string;
      pipe?: Array<"trim" | "removeWhitespace" | "normalizeSpaces" | "removeHtml">;
    }
> = z.union([
  z.string(),
  z.object({
    selector: z.string(),
    required: z.boolean().optional(),
    default: z.string().optional(),
    pipe: z.array(z.enum(["trim", "removeWhitespace", "normalizeSpaces", "removeHtml"])).optional()
  })
]);

const compactStepSchema: z.ZodType<
  | {
      make: string;
      from: "template";
      template: string;
      param: string;
      values: string[];
    }
  | {
      each: string;
      as: string;
      index?: string;
      do: unknown[];
    }
  | {
      open: string;
      wait?: "load" | "domcontentloaded" | "networkidle" | "commit";
      timeout?: number;
    }
  | {
      extract: string;
      mode?: "replace" | "append";
      timeout?: number;
      onError?: "skip" | "partial" | "throw";
      frame?: string;
      fields: Record<string, z.infer<typeof compactFieldSchema>>;
    }
  | {
      wait: number;
    }
  | {
      type: string;
      value: string;
      clear?: boolean;
      enter?: boolean;
      delay?: number;
      frame?: string;
      timeout?: number;
    }
  | {
      click: string;
      wait?: "load" | "domcontentloaded" | "networkidle" | "commit" | "" | number;
      scroll?: boolean;
      frame?: string;
      timeout?: number;
    }
  | {
      select: string;
      value?: string;
      text?: string;
      index?: number;
      wait?: "load" | "domcontentloaded" | "networkidle" | "commit" | "" | number;
      frame?: string;
      timeout?: number;
    }
  | {
      download: string;
      trigger?: string;
      file?: string;
      timeout?: number;
      scroll?: boolean;
      frame?: string;
      actionTimeout?: number;
    }
  | {
      export: string;
      as: "json" | "xlsx";
      file: string;
      out?: string;
      options?: {
        persist?: {
          enabled?: boolean;
          compareBy?: string[];
        };
        download?: {
          source?: "file" | "database";
        };
        cleanup?: {
          deleteFileAfterRun?: "never" | "when_persisted_or_emailed";
        };
        diff?: {
          enabled?: boolean;
          statusColumn?: string;
          highlightUpdatedCells?: boolean;
        };
      };
    }
  | {
      email: {
        toResourceIds?: string[];
        to?: string[];
        cc?: string[];
        bcc?: string[];
        subject: string;
        text?: string;
        html?: string;
        attachments?: {
          exports?: "none" | "last" | "all";
          paths?: string[];
        };
        retryAttempts?: number;
        onError?: "fail" | "continue";
      };
    }
> = z.lazy(() =>
  z.union([
    z.object({
      make: z.string(),
      from: z.literal("template"),
      template: z.string(),
      param: z.string(),
      values: z.array(z.string())
    }),
    z.object({
      each: z.string(),
      as: z.string(),
      index: z.string().optional(),
      do: z.array(compactStepSchema)
    }),
    z.object({
      open: z.string(),
      wait: z.enum(["load", "domcontentloaded", "networkidle", "commit"]).optional(),
      timeout: z.number().int().positive().optional()
    }),
    z.object({
      extract: z.string(),
      mode: z.enum(["replace", "append"]).optional(),
      timeout: z.number().int().positive().optional(),
      onError: z.enum(["skip", "partial", "throw"]).optional(),
      frame: z.string().optional(),
      fields: z.record(z.string(), compactFieldSchema)
    }),
    z.object({
      wait: z.number().int().min(0)
    }),
    z.object({
      type: z.string(),
      value: z.string(),
      clear: z.boolean().optional(),
      enter: z.boolean().optional(),
      delay: z.number().int().min(0).optional(),
      frame: z.string().optional(),
      timeout: z.number().int().positive().optional()
    }),
    z.object({
      click: z.string(),
      wait: z.union([z.enum(["load", "domcontentloaded", "networkidle", "commit", ""]), z.number().int().min(0)]).optional(),
      scroll: z.boolean().optional(),
      frame: z.string().optional(),
      timeout: z.number().int().positive().optional()
    }),
    z.object({
      select: z.string(),
      value: z.string().optional(),
      text: z.string().optional(),
      index: z.number().int().min(0).optional(),
      wait: z.union([z.enum(["load", "domcontentloaded", "networkidle", "commit", ""]), z.number().int().min(0)]).optional(),
      frame: z.string().optional(),
      timeout: z.number().int().positive().optional()
    }),
    z.object({
      download: z.string(),
      trigger: z.string().optional(),
      file: z.string().optional(),
      timeout: z.number().int().positive().optional(),
      scroll: z.boolean().optional(),
      frame: z.string().optional(),
      actionTimeout: z.number().int().positive().optional()
    }),
    z.object({
      export: z.string(),
      as: z.enum(["json", "xlsx"]),
      file: z.string(),
      out: z.string().optional(),
      options: exportFileOptionsSchema.optional()
    }),
    z.object({
      email: emailNodeConfigSchema
    })
  ])
);

const compactWorkflowSchema = z.object({
  id: z.string(),
  name: z.string(),
  vars: z.record(z.string(), z.unknown()).default({}),
  out: z.string().default("artifacts"),
  steps: z.array(compactStepSchema).min(1)
});

export const workflowNodeSchema = z.discriminatedUnion("type", [
  multiLinkNodeSchema,
  loopNodeSchema,
  openUrlNodeSchema,
  advancedExtractNodeSchema,
  waitNodeSchema,
  typeNodeSchema,
  clickNodeSchema,
  selectNodeSchema,
  downloadFileNodeSchema,
  exportFileNodeSchema,
  sendEmailNodeSchema
]);

export const workflowEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string().optional()
});

export const workflowDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  startNodeId: z.string(),
  variables: z.record(z.string(), z.unknown()).default({}),
  nodes: z.array(workflowNodeSchema).min(1),
  edges: z.array(workflowEdgeSchema).default([]),
  output: z
    .object({
      directory: z.string().default("artifacts")
    })
    .default({ directory: "artifacts" })
});

export type WorkflowDefinition = z.infer<typeof workflowDefinitionSchema>;
export type WorkflowNode = z.infer<typeof workflowNodeSchema>;
export type WorkflowEdge = z.infer<typeof workflowEdgeSchema>;
export type TransformDefinition = z.infer<typeof transformDefinitionSchema>;

export type NodeStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";

export type NodeExecutionResult = {
  status: NodeStatus;
  output?: unknown;
  error?: string;
};

type BrowserSession = {
  browser: Browser;
  browserContext?: BrowserContext;
  page: Page;
  pendingDownloads: Download[];
  lastStatusCode?: number;
  headless: boolean;
  pooled?: boolean;
  poolKey?: string;
};

export type ExecutionTrace = {
  nodeId: string;
  nodeType: WorkflowNode["type"];
  status: NodeStatus;
  startedAt: string;
  endedAt: string;
  output?: unknown;
  error?: string;
};

export type ExecutionContext = {
  runId: string;
  workflow: WorkflowDefinition;
  variables: Record<string, unknown>;
  traces: ExecutionTrace[];
  outputs: {
    files: string[];
    exports: ExportedOutputFile[];
  };
  emailEvents?: WorkflowEmailEvent[];
  browserSession?: BrowserSession;
  browserPool?: BrowserPool;
  browserPoolKey?: string;
  suppressExports?: boolean;
  capturedExports?: CapturedExport[];
  outputDirectory: string;
  preferredHeadless?: boolean;
  allowHeadfulFallback?: boolean;
};

export type CapturedExport = {
  dataVariable: string;
  format: "json" | "xlsx";
  filename: string;
  outputVariable?: string;
  data: unknown;
  options: ExportFileOptions;
};

export type ExportFileOptions = z.infer<typeof exportFileOptionsSchema>;

export type ExportedOutputFile = {
  path: string;
  dataVariable: string;
  format: "json" | "xlsx";
  filename: string;
  outputVariable?: string;
  data: Record<string, unknown>[];
  options: ExportFileOptions;
};

export type WorkflowEmailNodeConfig = z.infer<typeof emailNodeConfigSchema>;

export type WorkflowEmailMessage = {
  nodeId: string;
  config: WorkflowEmailNodeConfig;
  resolved: {
    subject: string;
    text?: string;
    html?: string;
    attachmentPaths: string[];
  };
};

export type WorkflowEmailAttempt = {
  attemptNumber: number;
  phase: "automatic" | "manual";
  status: "succeeded" | "failed";
  startedAt: string;
  endedAt: string;
  error?: string;
};

export type WorkflowEmailEvent = {
  eventId: string;
  nodeId: string;
  status: "succeeded" | "failed";
  onError: "fail" | "continue";
  retryAttempts: number;
  continuedAfterFailure: boolean;
  resolved: {
    subject: string;
    text?: string;
    html?: string;
    attachmentPaths: string[];
    to: string[];
    cc: string[];
    bcc: string[];
  };
  attempts: WorkflowEmailAttempt[];
};

export type WorkflowEmailSender = (
  message: WorkflowEmailMessage,
  context: ExecutionContext
) => Promise<unknown>;

export type FlatRunProfile = "safe" | "balanced" | "aggressive";

export type FlatRunOptions = {
  concurrency?: number;
  profile?: FlatRunProfile;
  outputPath?: string;
  headless?: boolean;
  allowHeadfulFallback?: boolean;
  sendEmail?: WorkflowEmailSender;
};

export type FlatItemContext = {
  index: number;
  value: unknown;
  itemVariable: string;
  indexVariable: string;
};

export type FlatItemResult = {
  index: number;
  input: unknown;
  status: NodeStatus;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  output?: unknown;
  error?: string;
  errorType?: string;
  artifacts: string[];
  runId: string;
  traces: ExecutionTrace[];
  emailEvents?: WorkflowEmailEvent[];
};

export type FlatExecutionSummary = {
  workflowId: string;
  runId: string;
  mode: "flat";
  totalItems: number;
  succeeded: number;
  failed: number;
  skipped: number;
  outputPath: string;
  results: FlatItemResult[];
  errorSummary: Record<string, number>;
  postArtifacts?: string[];
  postTraces?: ExecutionTrace[];
  postEmailEvents?: WorkflowEmailEvent[];
  exportedOutputs: ExportedOutputFile[];
};

type CompactWorkflowDefinition = z.infer<typeof compactWorkflowSchema>;
type CompactStep = z.infer<typeof compactStepSchema>;

type NodeHandler<T extends WorkflowNode = WorkflowNode> = {
  execute(node: T, context: ExecutionContext): Promise<NodeExecutionResult>;
};

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getValueByPath(source: unknown, path: string): unknown {
  const normalized = path.trim();
  if (!normalized) {
    return undefined;
  }

  const segments = normalized.split(".");
  let current: unknown = source;

  for (const segment of segments) {
    const match = segment.match(/^([^\[]+)(?:\[(\d+)\])?$/);
    if (!match) {
      return undefined;
    }
    const [, key, index] = match;
    if (current === undefined || current === null || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
    if (index !== undefined) {
      if (!Array.isArray(current)) {
        return undefined;
      }
      current = current[Number(index)];
    }
  }

  return current;
}

export function resolveVariableReference(reference: string, context: ExecutionContext): unknown {
  if (reference.startsWith("__")) {
    return getValueByPath(
      {
        __runId: context.runId,
        __workflowId: context.workflow.id
      },
      reference
    );
  }
  return getValueByPath(context.variables, reference);
}

export function interpolateTemplate(template: string, context: ExecutionContext): string {
  return template.replace(interpolationPattern, (_, expression: string) => {
    const value = resolveVariableReference(expression.trim(), context);
    return value === undefined || value === null ? "" : String(value);
  });
}

function ensureArray(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (value === undefined || value === null) {
    return [];
  }
  return [value];
}

function applyTransform(value: string, definition: TransformDefinition): string {
  switch (definition.function) {
    case "trim":
      return value.trim();
    case "removeWhitespace":
      return value.replace(/\s+/g, "");
    case "normalizeSpaces":
      return value.replace(/\s+/g, " ").trim();
    case "removeHtml":
      return value.replace(/<[^>]+>/g, " ");
  }
}

function applyTransforms(value: string, transforms: TransformDefinition[] | undefined): string {
  return (transforms ?? []).reduce((current, transform) => applyTransform(current, transform), value);
}

type BrowserPoolEntry = {
  browser: Browser;
  headless: boolean;
  useCount: number;
  activeCount: number;
};

export class BrowserPool {
  private readonly entries = new Map<string, BrowserPoolEntry>();

  constructor(private readonly recycleAfterUses = 50) {}

  private makeEntryKey(poolKey: string, headless: boolean): string {
    return `${poolKey}::${headless ? "headless" : "headful"}`;
  }

  async acquire(poolKey: string, headless: boolean): Promise<BrowserSession> {
    const entryKey = this.makeEntryKey(poolKey, headless);
    let entry = this.entries.get(entryKey);

    if (!entry) {
      entry = {
        browser: await chromium.launch({ headless }),
        headless,
        useCount: 0,
        activeCount: 0
      };
      this.entries.set(entryKey, entry);
    }

    entry.useCount += 1;
    entry.activeCount += 1;

    const browserContext = await entry.browser.newContext({ viewport: { width: 1440, height: 2000 } });
    const page = await browserContext.newPage();
    const pendingDownloads: Download[] = [];
    page.on("download", (download) => {
      pendingDownloads.push(download);
    });

    return {
      browser: entry.browser,
      browserContext,
      page,
      pendingDownloads,
      headless,
      pooled: true,
      poolKey
    };
  }

  async release(session: BrowserSession): Promise<void> {
    try {
      await session.browserContext?.close();
    } finally {
      if (!session.poolKey) {
        return;
      }
      const entryKey = this.makeEntryKey(session.poolKey, session.headless);
      const entry = this.entries.get(entryKey);
      if (!entry) {
        return;
      }
      entry.activeCount = Math.max(0, entry.activeCount - 1);
      if (entry.activeCount === 0 && entry.useCount >= this.recycleAfterUses) {
        await entry.browser.close();
        this.entries.delete(entryKey);
      }
    }
  }

  async closeAll(): Promise<void> {
    const entries = [...this.entries.values()];
    this.entries.clear();
    await Promise.all(entries.map(async (entry) => entry.browser.close()));
  }
}

async function getBrowserSession(context: ExecutionContext, urlHint?: string): Promise<BrowserSession> {
  if (context.browserSession) {
    return context.browserSession;
  }

  if (context.browserPool) {
    const preferredHeadless = context.preferredHeadless ?? true;
    const poolKey = context.browserPoolKey ?? (() => {
      if (!urlHint) {
        return context.workflow.id;
      }
      try {
        return new URL(urlHint).hostname;
      } catch {
        return context.workflow.id;
      }
    })();
    context.browserPoolKey = poolKey;
    context.browserSession = await context.browserPool.acquire(poolKey, preferredHeadless);
    return context.browserSession;
  }

  const browser = await chromium.launch({ headless: context.preferredHeadless ?? true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 2000 } });
  const pendingDownloads: Download[] = [];
  page.on("download", (download) => {
    pendingDownloads.push(download);
  });
  context.browserSession = { browser, page, pendingDownloads, headless: context.preferredHeadless ?? true };
  return context.browserSession;
}

async function replaceBrowserSession(context: ExecutionContext, headless: boolean): Promise<BrowserSession> {
  if (context.browserSession) {
    await closeBrowserSession(context);
  }

  if (context.browserPool) {
    const poolKey = context.browserPoolKey ?? context.workflow.id;
    context.browserSession = await context.browserPool.acquire(poolKey, headless);
    return context.browserSession;
  }

  const browser = await chromium.launch({ headless });
  const page = await browser.newPage({ viewport: { width: 1440, height: 2000 } });
  const pendingDownloads: Download[] = [];
  page.on("download", (download) => {
    pendingDownloads.push(download);
  });

  context.browserSession = {
    browser,
    page,
    pendingDownloads,
    headless
  };

  return context.browserSession;
}

async function closeBrowserSession(context: ExecutionContext): Promise<void> {
  if (!context.browserSession) {
    return;
  }

  const session = context.browserSession;
  context.browserSession = undefined;

  if (session.pooled && context.browserPool) {
    await context.browserPool.release(session);
    return;
  }

  await session.browserContext?.close().catch(() => undefined);
  await session.browser.close().catch(() => undefined);
}

async function describePageState(session: BrowserSession): Promise<string> {
  const title = await session.page.title().catch(() => "");
  const frameCount = session.page.frames().length;
  return `url=${session.page.url()} title="${title}" status=${session.lastStatusCode ?? "unknown"} frames=${frameCount}`;
}

function isNumericWait(value: string): boolean {
  const numericWait = Number(value);
  return !Number.isNaN(numericWait) && `${numericWait}` === value.trim();
}

type LocatorRoot = Page | Frame | FrameLocator;

async function findRootWithSelector(session: BrowserSession, selector: string): Promise<LocatorRoot | null> {
  if ((await session.page.locator(selector).count()) > 0) {
    return session.page;
  }

  for (const frame of session.page.frames()) {
    if (frame === session.page.mainFrame()) {
      continue;
    }
    if ((await frame.locator(selector).count()) > 0) {
      return frame;
    }
  }

  return null;
}

async function getLocatorRoot(
  session: BrowserSession,
  iframeSelector: string | undefined,
  context: ExecutionContext,
  selector: string,
  timeout: number
): Promise<LocatorRoot> {
  const resolvedFrame = interpolateTemplate(iframeSelector ?? "", context).trim();
  const resolvedSelector = interpolateTemplate(selector, context);

  if (!resolvedFrame) {
    return (await findRootWithSelector(session, resolvedSelector)) ?? session.page;
  }

  const iframe = session.page.locator(resolvedFrame).first();
  try {
    await iframe.waitFor({ state: "attached", timeout });
  } catch {
    const fallbackRoot = await findRootWithSelector(session, resolvedSelector);
    if (fallbackRoot) {
      return fallbackRoot;
    }
    const pageState = await describePageState(session);
    throw new Error(`Iframe "${resolvedFrame}" was not attached within ${timeout}ms. ${pageState}`);
  }

  const root = session.page.frameLocator(resolvedFrame);
  try {
    await root.locator("body").first().waitFor({ state: "attached", timeout });
  } catch {
    const fallbackRoot = await findRootWithSelector(session, resolvedSelector);
    if (fallbackRoot) {
      return fallbackRoot;
    }
    const pageState = await describePageState(session);
    throw new Error(`Iframe "${resolvedFrame}" did not finish loading within ${timeout}ms. ${pageState}`);
  }

  return root;
}

async function getActionLocator(
  session: BrowserSession,
  context: ExecutionContext,
  selector: string,
  iframeSelector: string | undefined,
  timeout: number
) {
  const resolvedSelector = interpolateTemplate(selector, context);
  const root = await getLocatorRoot(session, iframeSelector, context, selector, timeout);
  const locator = root.locator(resolvedSelector).first();
  try {
    await locator.waitFor({ state: "visible", timeout });
  } catch {
    const pageState = await describePageState(session);
    throw new Error(`Selector "${resolvedSelector}" was not visible within ${timeout}ms. ${pageState}`);
  }
  return locator;
}

function setVariable(context: ExecutionContext, key: string, value: unknown): void {
  context.variables[key] = value;
}

function buildOutputPath(context: ExecutionContext, filenameTemplate: string, format: "json" | "xlsx"): string {
  const resolvedFilename = interpolateTemplate(filenameTemplate, context);
  const filename = resolvedFilename.endsWith(`.${format}`) ? resolvedFilename : `${resolvedFilename}.${format}`;
  return resolve(context.outputDirectory, filename);
}

function toTransforms(pipe: Array<"trim" | "removeWhitespace" | "normalizeSpaces" | "removeHtml"> | undefined) {
  if (!pipe || pipe.length === 0) {
    return undefined;
  }
  return {
    transforms: pipe.map((item) => ({ function: item })),
    onError: "skip" as const
  };
}

function toFieldDefinition(name: string, definition: z.infer<typeof compactFieldSchema>) {
  if (typeof definition === "string") {
    return {
      name,
      selector: definition,
      required: false
    };
  }

  return {
    name,
    selector: definition.selector,
    required: definition.required ?? false,
    default: definition.default,
    transforms: toTransforms(definition.pipe)
  };
}

function createNodeId(prefix: string, counter: { value: number }) {
  counter.value += 1;
  return `${prefix}_${counter.value}`;
}

function compileCompactSteps(
  steps: CompactStep[],
  accumulator: { nodes: WorkflowNode[]; edges: WorkflowEdge[]; counter: { value: number } },
  options?: { stopTarget?: string }
): { startId: string; endIds: string[] } {
  let startId = "";
  let previousEndIds: string[] = [];

  for (const step of steps) {
    let compiled: { startId: string; endIds: string[] };

    if ("make" in step) {
      const id = createNodeId("make", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "multi-link",
        label: step.make,
        config: {
          config: {
            mode: "template",
            template: step.template,
            parameterName: step.param,
            parameters: step.values
          },
          outputVariable: step.make
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("each" in step) {
      const loopId = createNodeId("loop", accumulator.counter);
      const loopNode: z.infer<typeof loopNodeSchema> = {
        id: loopId,
        type: "loop",
        label: step.each,
        config: {
          dataVariable: step.each,
          itemVariable: step.as,
          indexVariable: step.index ?? `${step.as}Index`
        }
      };
      accumulator.nodes.push(loopNode);
      const body = compileCompactSteps(step.do as CompactStep[], accumulator, { stopTarget: options?.stopTarget });
      accumulator.edges.push({ from: loopId, to: body.startId, label: "body" });
      compiled = { startId: loopId, endIds: [loopId] };
      compiled.endIds = [loopId];
      if (options?.stopTarget) {
        accumulator.edges.push({ from: loopId, to: options.stopTarget, label: "next" });
      }
    } else if ("open" in step) {
      const id = createNodeId("open", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "open-url",
        label: "Open",
        config: {
          url: step.open,
          waitUntil: step.wait ?? "domcontentloaded",
          timeout: step.timeout ?? 30000
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("extract" in step) {
      const id = createNodeId("extract", accumulator.counter);
      const append = step.mode === "append";
      accumulator.nodes.push({
        id,
        type: "advanced-extract",
        label: step.extract,
        config: {
          mode: "single",
          outputVariable: append ? `${step.extract}Item` : step.extract,
          appendToVariable: append ? step.extract : undefined,
          outputMode: append ? "append" : "replace",
          timeout: step.timeout ?? 10000,
          onError: step.onError ?? "partial",
          fields: Object.entries(step.fields).map(([name, definition]) => toFieldDefinition(name, definition)),
          baseSelector: "",
          iframeSelector: step.frame ?? ""
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("wait" in step && typeof step.wait === "number") {
      const id = createNodeId("wait", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "wait",
        label: "Wait",
        config: {
          ms: step.wait
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("type" in step && "value" in step) {
      const id = createNodeId("type", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "type",
        label: "Type",
        config: {
          selector: step.type,
          text: step.value,
          clearFirst: step.clear ?? false,
          pressEnter: step.enter ?? false,
          delay: step.delay ?? 0,
          iframeSelector: step.frame ?? "",
          timeout: step.timeout ?? 15000
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("click" in step) {
      const id = createNodeId("click", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "click",
        label: "Click",
        config: {
          selector: step.click,
          waitAfter: step.wait === undefined ? "" : String(step.wait),
          scrollIntoView: step.scroll ?? false,
          iframeSelector: step.frame ?? "",
          timeout: step.timeout ?? 15000
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("select" in step) {
      const id = createNodeId("select", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "select",
        label: "Select",
        config: {
          selector: step.select,
          value: step.value ?? "",
          text: step.text ?? "",
          index: step.index,
          waitAfter: step.wait === undefined ? "" : String(step.wait),
          iframeSelector: step.frame ?? "",
          timeout: step.timeout ?? 15000
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("download" in step) {
      const id = createNodeId("download", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "download-file",
        label: "Download",
        config: {
          outputVariable: step.download,
          triggerSelector: step.trigger ?? "",
          customFilename: step.file ?? "",
          timeout: step.timeout ?? 30000,
          scrollIntoView: step.scroll ?? false,
          iframeSelector: step.frame ?? "",
          actionTimeout: step.actionTimeout ?? 15000
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("export" in step) {
      const id = createNodeId("export", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "export-file",
        label: "Export",
        config: {
          dataVariable: step.export,
          format: step.as,
          filename: step.file,
          outputVariable: step.out,
          options: exportFileOptionsSchema.parse(step.options ?? {})
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else if ("email" in step) {
      const id = createNodeId("email", accumulator.counter);
      accumulator.nodes.push({
        id,
        type: "send-email",
        label: "Send email",
        config: {
          toResourceIds: step.email.toResourceIds ?? [],
          to: step.email.to ?? [],
          cc: step.email.cc ?? [],
          bcc: step.email.bcc ?? [],
          subject: step.email.subject,
          text: step.email.text,
          html: step.email.html,
          attachments: {
            exports: step.email.attachments?.exports ?? "none",
            paths: step.email.attachments?.paths ?? []
          },
          retryAttempts: step.email.retryAttempts ?? 0,
          onError: step.email.onError ?? "fail"
        }
      });
      compiled = { startId: id, endIds: [id] };
    } else {
      throw new Error("Unsupported compact workflow step");
    }

    if (!startId) {
      startId = compiled.startId;
    }

    if (previousEndIds.length > 0) {
      for (const endId of previousEndIds) {
        const node = accumulator.nodes.find((item) => item.id === endId);
        if (node?.type !== "loop") {
          accumulator.edges.push({ from: endId, to: compiled.startId });
        }
      }
    }

    previousEndIds = compiled.endIds;
  }

  return { startId, endIds: previousEndIds };
}

function compileCompactWorkflow(raw: CompactWorkflowDefinition): WorkflowDefinition {
  const counter = { value: 0 };
  const exportAccumulator = {
    nodes: [] as WorkflowNode[],
    edges: [] as WorkflowEdge[],
    counter
  };
  const afterAccumulator = {
    nodes: [] as WorkflowNode[],
    edges: [] as WorkflowEdge[],
    counter
  };
  const mainAccumulator = {
    nodes: [] as WorkflowNode[],
    edges: [] as WorkflowEdge[],
    counter
  };

  const exportIndex = raw.steps.findIndex((step) => "export" in step);
  const exportStep = exportIndex >= 0 ? raw.steps[exportIndex] : undefined;
  const beforeExportSteps = exportIndex >= 0 ? raw.steps.slice(0, exportIndex) : raw.steps;
  const afterExportSteps = exportIndex >= 0 ? raw.steps.slice(exportIndex + 1) : [];

  const exportCompiled = exportStep && "export" in exportStep
    ? compileCompactSteps([exportStep], exportAccumulator)
    : null;
  const compiledMain = beforeExportSteps.length > 0
    ? compileCompactSteps(beforeExportSteps, mainAccumulator, {
        stopTarget: exportCompiled?.startId
      })
    : null;
  const compiledAfter = afterExportSteps.length > 0
    ? compileCompactSteps(afterExportSteps, afterAccumulator)
    : null;

  if (exportCompiled?.startId) {
    for (const endId of compiledMain?.endIds ?? []) {
      const alreadyConnected = mainAccumulator.edges.some(
        (edge) => edge.from === endId && edge.to === exportCompiled.startId
      );
      const endNode = mainAccumulator.nodes.find((node) => node.id === endId);

      if (!alreadyConnected && endNode?.type !== "loop") {
        mainAccumulator.edges.push({ from: endId, to: exportCompiled.startId });
      }
    }
  }

  if (exportCompiled?.startId && compiledAfter?.startId) {
    const exportEndIds = exportCompiled.endIds.length > 0 ? exportCompiled.endIds : [exportCompiled.startId];
    for (const endId of exportEndIds) {
      exportAccumulator.edges.push({ from: endId, to: compiledAfter.startId });
    }
  }

  const startNodeId = compiledMain?.startId ?? exportCompiled?.startId ?? compiledAfter?.startId ?? "";

  return {
    id: raw.id,
    name: raw.name,
    startNodeId,
    variables: raw.vars,
    nodes: [...mainAccumulator.nodes, ...exportAccumulator.nodes, ...afterAccumulator.nodes],
    edges: [...mainAccumulator.edges, ...exportAccumulator.edges, ...afterAccumulator.edges],
    output: {
      directory: raw.out
    }
  };
}

class MultiLinkHandler implements NodeHandler<z.infer<typeof multiLinkNodeSchema>> {
  async execute(node: z.infer<typeof multiLinkNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const { template, parameterName, parameters } = node.config.config;
    const urls = parameters.map((parameter) =>
      template.replaceAll(`{{${parameterName}}}`, interpolateTemplate(parameter, context))
    );
    setVariable(context, node.config.outputVariable, urls);
    return { status: "succeeded", output: urls };
  }
}

class OpenUrlHandler implements NodeHandler<z.infer<typeof openUrlNodeSchema>> {
  async execute(node: z.infer<typeof openUrlNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const url = interpolateTemplate(node.config.url, context);
    let session = await getBrowserSession(context, url);
    let response: Awaited<ReturnType<Page["goto"]>> | null = null;

    const navigateWithFallback = async (activeSession: BrowserSession) => {
      try {
        return await activeSession.page.goto(url, {
          waitUntil: node.config.waitUntil,
          timeout: node.config.timeout
        });
      } catch (error) {
        const isTimeout = error instanceof Error && error.name === "TimeoutError";
        const canFallback = isTimeout && node.config.waitUntil !== "commit";

        if (!canFallback) {
          throw error;
        }

        return activeSession.page.goto(url, {
          waitUntil: "commit",
          timeout: node.config.timeout
        });
      }
    };

    response = await navigateWithFallback(session);
    session.lastStatusCode = response?.status();

    const title = await session.page.title().catch(() => "");
    const blockedByHeadless =
      context.allowHeadfulFallback !== false &&
      session.headless &&
      (response?.status() === 403 || title.includes("403 Forbidden"));

    if (blockedByHeadless) {
      session = await replaceBrowserSession(context, false);
      response = await navigateWithFallback(session);
      session.lastStatusCode = response?.status();
    }

    return { status: "succeeded", output: { url: session.page.url() } };
  }
}

class WaitHandler implements NodeHandler<z.infer<typeof waitNodeSchema>> {
  async execute(node: z.infer<typeof waitNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const resolved = interpolateTemplate(String(node.config.ms), context);
    const ms = Number(resolved);
    await sleep(ms);
    return { status: "succeeded", output: { waitedMs: ms } };
  }
}

class TypeHandler implements NodeHandler<z.infer<typeof typeNodeSchema>> {
  async execute(node: z.infer<typeof typeNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const session = await getBrowserSession(context);
    const locator = await getActionLocator(
      session,
      context,
      node.config.selector,
      node.config.iframeSelector,
      node.config.timeout
    );
    if (node.config.clearFirst) {
      await locator.fill("");
    }
    const text = interpolateTemplate(node.config.text, context);
    await locator.type(text, { delay: node.config.delay });
    if (node.config.pressEnter) {
      await locator.press("Enter");
    }
    return { status: "succeeded", output: { typed: text } };
  }
}

class ClickHandler implements NodeHandler<z.infer<typeof clickNodeSchema>> {
  async execute(node: z.infer<typeof clickNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const session = await getBrowserSession(context);
    const locator = await getActionLocator(
      session,
      context,
      node.config.selector,
      node.config.iframeSelector,
      node.config.timeout
    );
    if (node.config.scrollIntoView) {
      await locator.scrollIntoViewIfNeeded();
    }

    if (node.config.waitAfter) {
      const numericWait = Number(node.config.waitAfter);
      if (isNumericWait(node.config.waitAfter)) {
        await locator.click();
        await sleep(numericWait);
      } else {
        const waitUntil = node.config.waitAfter as "load" | "domcontentloaded" | "networkidle" | "commit";
        await Promise.allSettled([
          session.page.waitForNavigation({ waitUntil, timeout: node.config.timeout }),
          locator.click()
        ]);
      }
    } else {
      await locator.click();
    }

    return { status: "succeeded", output: { clicked: true } };
  }
}

class SelectHandler implements NodeHandler<z.infer<typeof selectNodeSchema>> {
  async execute(node: z.infer<typeof selectNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const session = await getBrowserSession(context);
    const locator = await getActionLocator(
      session,
      context,
      node.config.selector,
      node.config.iframeSelector,
      node.config.timeout
    );

    if (node.config.value) {
      await locator.selectOption({ value: interpolateTemplate(node.config.value, context) });
    } else if (node.config.text) {
      await locator.selectOption({ label: interpolateTemplate(node.config.text, context) });
    } else if (node.config.index !== undefined) {
      await locator.selectOption({ index: node.config.index });
    } else {
      throw new Error("Select node requires value, text, or index");
    }

    if (node.config.waitAfter) {
      const numericWait = Number(node.config.waitAfter);
      if (isNumericWait(node.config.waitAfter)) {
        await sleep(numericWait);
      }
    }

    return {
      status: "succeeded",
      output: {
        selector: node.config.selector,
        value: node.config.value || node.config.text || node.config.index
      }
    };
  }
}

class AdvancedExtractHandler implements NodeHandler<z.infer<typeof advancedExtractNodeSchema>> {
  async execute(node: z.infer<typeof advancedExtractNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const session = await getBrowserSession(context);
    const root = await getLocatorRoot(
      session,
      node.config.iframeSelector,
      context,
      node.config.baseSelector || "body",
      node.config.timeout
    );
    const container =
      node.config.baseSelector.trim().length > 0
        ? root.locator(interpolateTemplate(node.config.baseSelector, context)).first()
        : root.locator("body");

    const record: Record<string, unknown> = {};

    for (const field of node.config.fields) {
      try {
        const locator = container.locator(interpolateTemplate(field.selector, context)).first();
        await locator.waitFor({ state: "attached", timeout: node.config.timeout });
        const html = (await locator.evaluate((element) => (element as HTMLElement).innerHTML)) ?? "";
        let value = applyTransforms(html, field.transforms?.transforms);
        if (value.length === 0 && field.default !== undefined) {
          value = field.default;
        }
        if (value.length === 0 && field.required) {
          throw new Error(`Required field ${field.name} is empty`);
        }
        record[field.name] = value.length > 0 ? value : (field.default ?? null);
      } catch (error) {
        if (field.default !== undefined) {
          record[field.name] = field.default;
          continue;
        }
        if (!field.required || node.config.onError === "partial" || node.config.onError === "skip") {
          record[field.name] = null;
          continue;
        }
        throw error;
      }
    }

    const outputVariable = node.config.appendToVariable ?? node.config.outputVariable;
    if (node.config.outputMode === "append") {
      const existing = ensureArray(resolveVariableReference(outputVariable, context));
      const next = [...existing, record];
      setVariable(context, outputVariable, next);
    } else {
      setVariable(context, node.config.outputVariable, record);
    }

    return { status: "succeeded", output: record };
  }
}

class DownloadFileHandler implements NodeHandler<z.infer<typeof downloadFileNodeSchema>> {
  async execute(node: z.infer<typeof downloadFileNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const session = await getBrowserSession(context);
    const timeout = node.config.timeout;

    let download = session.pendingDownloads.shift();

    if (!download && node.config.triggerSelector) {
      const locator = await getActionLocator(
        session,
        context,
        node.config.triggerSelector,
        node.config.iframeSelector,
        node.config.actionTimeout
      );
      if (node.config.scrollIntoView) {
        await locator.scrollIntoViewIfNeeded();
      }
      const [triggered] = await Promise.all([
        session.page.waitForEvent("download", { timeout }),
        locator.click()
      ]);
      download = triggered;
    }

    if (!download) {
      download = await session.page.waitForEvent("download", { timeout });
    }

    const suggested = await download.suggestedFilename();
    const desiredName = node.config.customFilename.trim()
      ? interpolateTemplate(node.config.customFilename, context)
      : suggested;
    const outputPath = resolve(context.outputDirectory, desiredName);
    mkdirSync(dirname(outputPath), { recursive: true });
    await download.saveAs(outputPath);

    context.outputs.files.push(outputPath);
    setVariable(context, node.config.outputVariable, outputPath);

    return { status: "succeeded", output: { outputPath } };
  }
}

class ExportFileHandler implements NodeHandler<z.infer<typeof exportFileNodeSchema>> {
  async execute(node: z.infer<typeof exportFileNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    const data = resolveVariableReference(node.config.dataVariable, context);
    const normalizedRows = normalizeRows(data);

    if (context.suppressExports) {
      const capture: CapturedExport = {
        dataVariable: node.config.dataVariable,
        format: node.config.format,
        filename: node.config.filename,
        outputVariable: node.config.outputVariable,
        data,
        options: node.config.options
      };
      context.capturedExports ??= [];
      context.capturedExports.push(capture);
      if (node.config.outputVariable) {
        setVariable(context, node.config.outputVariable, data);
      }
      return { status: "succeeded", output: { captured: true, dataVariable: node.config.dataVariable } };
    }

    const outputPath = buildOutputPath(context, node.config.filename, node.config.format);
    mkdirSync(dirname(outputPath), { recursive: true });

    if (node.config.format === "json") {
      writeFileSync(outputPath, JSON.stringify(data, null, 2), "utf8");
    } else {
      const diff = node.config.options.diff
      const includeDiffStatus = diff.enabled
      const workbookBuffer = await buildExportWorkbookBuffer({
        rows: normalizedRows.map((row) => ({
          data: row,
          ...(includeDiffStatus ? { status: "new" as const } : {})
        })),
        includeDiffStatus,
        statusColumn: diff.statusColumn,
        highlightUpdatedCells: diff.highlightUpdatedCells,
      });
      writeFileSync(outputPath, Buffer.from(workbookBuffer));
    }

    context.outputs.files.push(outputPath);
    context.outputs.exports.push({
      path: outputPath,
      dataVariable: node.config.dataVariable,
      format: node.config.format,
      filename: outputPath.split(/[\\/]/).at(-1) ?? node.config.filename,
      outputVariable: node.config.outputVariable,
      data: normalizedRows,
      options: node.config.options
    });
    if (node.config.outputVariable) {
      setVariable(context, node.config.outputVariable, outputPath);
    }

    return { status: "succeeded", output: { outputPath } };
  }
}

function resolveEmailAttachmentPaths(config: WorkflowEmailNodeConfig, context: ExecutionContext): string[] {
  const attachmentPaths = new Set<string>();

  if (config.attachments.exports === "last") {
    const lastExport = context.outputs.exports.at(-1);
    if (lastExport) {
      attachmentPaths.add(lastExport.path);
    }
  } else if (config.attachments.exports === "all") {
    for (const exportFile of context.outputs.exports) {
      attachmentPaths.add(exportFile.path);
    }
  }

  for (const pathTemplate of config.attachments.paths) {
    const resolved = interpolateTemplate(pathTemplate, context).trim();
    if (!resolved) {
      continue;
    }

    const absolutePath = resolve(context.outputDirectory, resolved);
    attachmentPaths.add(absolutePath);
  }

  return [...attachmentPaths];
}

class SendEmailHandler implements NodeHandler<z.infer<typeof sendEmailNodeSchema>> {
  constructor(private readonly sendEmail?: WorkflowEmailSender) {}

  async execute(node: z.infer<typeof sendEmailNodeSchema>, context: ExecutionContext): Promise<NodeExecutionResult> {
    if (!this.sendEmail) {
      const error = "No email sender configured for this workflow execution.";
      if (node.config.onError === "continue") {
        return { status: "skipped", error, output: { continued: true } };
      }
      throw new Error(error);
    }

    const payload: WorkflowEmailMessage = {
      nodeId: node.id,
      config: node.config,
      resolved: {
        subject: interpolateTemplate(node.config.subject, context),
        text: node.config.text ? interpolateTemplate(node.config.text, context) : undefined,
        html: node.config.html ? interpolateTemplate(node.config.html, context) : undefined,
        attachmentPaths: resolveEmailAttachmentPaths(node.config, context)
      }
    };

    const attempts: WorkflowEmailAttempt[] = [];
    const totalAttempts = Math.max(1, (node.config.retryAttempts ?? 0) + 1);
    let lastError: Error | null = null;

    for (let attemptNumber = 1; attemptNumber <= totalAttempts; attemptNumber += 1) {
      const startedAt = new Date().toISOString();
      try {
        const result = await this.sendEmail(payload, context);
        const endedAt = new Date().toISOString();
        attempts.push({
          attemptNumber,
          phase: "automatic",
          status: "succeeded",
          startedAt,
          endedAt
        });

        const recipients = result && typeof result === "object" ? result as Record<string, unknown> : {};
        context.emailEvents ??= [];
        context.emailEvents.push({
          eventId: randomUUID(),
          nodeId: node.id,
          status: "succeeded",
          onError: node.config.onError,
          retryAttempts: node.config.retryAttempts ?? 0,
          continuedAfterFailure: false,
          resolved: {
            subject: payload.resolved.subject,
            text: payload.resolved.text,
            html: payload.resolved.html,
            attachmentPaths: payload.resolved.attachmentPaths,
            to: Array.isArray(recipients.to) ? recipients.to.filter((item): item is string => typeof item === "string") : [],
            cc: Array.isArray(recipients.cc) ? recipients.cc.filter((item): item is string => typeof item === "string") : [],
            bcc: Array.isArray(recipients.bcc) ? recipients.bcc.filter((item): item is string => typeof item === "string") : []
          },
          attempts
        });

        return {
          status: "succeeded",
          output: {
            subject: payload.resolved.subject,
            attachments: payload.resolved.attachmentPaths,
            result,
            attempts: attempts.length
          }
        };
      } catch (error) {
        const endedAt = new Date().toISOString();
        const message = error instanceof Error ? error.message : String(error);
        lastError = error instanceof Error ? error : new Error(message);
        attempts.push({
          attemptNumber,
          phase: "automatic",
          status: "failed",
          startedAt,
          endedAt,
          error: message
        });
      }
    }

    const lastErrorData =
      lastError && typeof lastError === "object" ? (lastError as unknown as Record<string, unknown>) : {};
    const failedRecipients =
      lastErrorData.recipients && typeof lastErrorData.recipients === "object"
        ? (lastErrorData.recipients as Record<string, unknown>)
        : {};

    context.emailEvents ??= [];
    context.emailEvents.push({
      eventId: randomUUID(),
      nodeId: node.id,
      status: "failed",
      onError: node.config.onError,
      retryAttempts: node.config.retryAttempts ?? 0,
      continuedAfterFailure: node.config.onError === "continue",
      resolved: {
        subject: payload.resolved.subject,
        text: payload.resolved.text,
        html: payload.resolved.html,
        attachmentPaths:
          Array.isArray(lastErrorData.attachments)
            ? lastErrorData.attachments.filter((item): item is string => typeof item === "string")
            : payload.resolved.attachmentPaths,
        to: Array.isArray(failedRecipients.to) ? failedRecipients.to.filter((item): item is string => typeof item === "string") : [],
        cc: Array.isArray(failedRecipients.cc) ? failedRecipients.cc.filter((item): item is string => typeof item === "string") : [],
        bcc: Array.isArray(failedRecipients.bcc) ? failedRecipients.bcc.filter((item): item is string => typeof item === "string") : []
      },
      attempts
    });

    const message = lastError?.message ?? "No fue posible enviar el correo."
    if (node.config.onError === "continue") {
      return {
        status: "skipped",
        error: message,
        output: {
          continued: true,
          attachments: payload.resolved.attachmentPaths,
          attempts: attempts.length
        }
      };
    }

    throw lastError ?? new Error(message);
  }
}

function createNodeRegistry(options: { sendEmail?: WorkflowEmailSender } = {}) {
  return {
    "multi-link": new MultiLinkHandler(),
    loop: null,
    "open-url": new OpenUrlHandler(),
    "advanced-extract": new AdvancedExtractHandler(),
    wait: new WaitHandler(),
    type: new TypeHandler(),
    click: new ClickHandler(),
    select: new SelectHandler(),
    "download-file": new DownloadFileHandler(),
    "export-file": new ExportFileHandler(),
    "send-email": new SendEmailHandler(options.sendEmail)
  } as const;
}

type WorkflowRegistry = ReturnType<typeof createNodeRegistry>;

export type WorkflowEngineOptions = {
  headless?: boolean;
  allowHeadfulFallback?: boolean;
  sendEmail?: WorkflowEmailSender;
};

export class WorkflowEngine {
  private readonly nodes = new Map<string, WorkflowNode>();
  private readonly outgoing = new Map<string, WorkflowEdge[]>();
  private readonly registry: WorkflowRegistry;

  constructor(
    private readonly workflow: WorkflowDefinition,
    private readonly options: WorkflowEngineOptions = {}
  ) {
    for (const node of workflow.nodes) {
      this.nodes.set(node.id, node);
    }
    for (const edge of workflow.edges) {
      const bucket = this.outgoing.get(edge.from) ?? [];
      bucket.push(edge);
      this.outgoing.set(edge.from, bucket);
    }
    this.registry = createNodeRegistry({
      sendEmail: this.options.sendEmail
    });
  }

  async run(): Promise<ExecutionContext> {
    const context: ExecutionContext = {
      runId: `run_${randomUUID()}`,
      workflow: this.workflow,
      variables: cloneJson(this.workflow.variables),
      traces: [],
      outputs: { files: [], exports: [] },
      emailEvents: [],
      outputDirectory: resolve(this.workflow.output.directory),
      preferredHeadless: this.options.headless ?? true,
      allowHeadfulFallback: this.options.allowHeadfulFallback ?? true
    };

    return this.runWithContext(context);
  }

  async runWithContext(context: ExecutionContext): Promise<ExecutionContext> {
    try {
      await this.executePath(this.workflow.startNodeId, context);
    } finally {
      await closeBrowserSession(context);
    }

    return context;
  }

  private getNode(id: string): WorkflowNode {
    const node = this.nodes.get(id);
    if (!node) {
      throw new Error(`Unknown node ${id}`);
    }
    return node;
  }

  private getOutgoingEdges(id: string): WorkflowEdge[] {
    return this.outgoing.get(id) ?? [];
  }

  private getDefaultNext(id: string): string | null {
    const nodeIndex = this.workflow.nodes.findIndex((node) => node.id === id);
    if (nodeIndex === -1 || nodeIndex === this.workflow.nodes.length - 1) {
      return null;
    }
    return this.workflow.nodes[nodeIndex + 1]?.id ?? null;
  }

  private getSingleNext(id: string): string | null {
    const edges = this.getOutgoingEdges(id);
    if (edges.length === 0) {
      return this.getDefaultNext(id);
    }
    if (edges.length > 1) {
      throw new Error(`Node ${id} has multiple outgoing edges but is not a loop`);
    }
    return edges[0].to;
  }

  private getLoopTargets(id: string): { bodyStart: string | null; next: string | null } {
    const edges = this.getOutgoingEdges(id);
    const body = edges.find((edge) => edge.label === "body")?.to ?? this.getDefaultNext(id);
    const next = edges.find((edge) => edge.label === "next")?.to ?? null;
    return { bodyStart: body, next };
  }

  private async executePath(startNodeId: string | null, context: ExecutionContext, stopBeforeId?: string | null): Promise<void> {
    let currentId = startNodeId;
    const iterationGuard = new Map<string, number>();

    while (currentId && currentId !== stopBeforeId) {
      const visits = (iterationGuard.get(currentId) ?? 0) + 1;
      iterationGuard.set(currentId, visits);
      if (visits > this.workflow.nodes.length + 5) {
        throw new Error(`Potential cycle detected around node ${currentId}`);
      }

      const node = this.getNode(currentId);

      if (node.type === "loop") {
        currentId = await this.executeLoop(node, context);
        continue;
      }

      const startedAt = new Date().toISOString();
      try {
        const handler = this.registry[node.type];
        if (!handler) {
          throw new Error(`No handler registered for node type ${node.type}`);
        }
        const result = await handler.execute(node as never, context);
        context.traces.push({
          nodeId: node.id,
          nodeType: node.type,
          status: result.status,
          startedAt,
          endedAt: new Date().toISOString(),
          output: result.output,
          error: result.error
        });
      } catch (error) {
        context.traces.push({
          nodeId: node.id,
          nodeType: node.type,
          status: "failed",
          startedAt,
          endedAt: new Date().toISOString(),
          error: error instanceof Error ? error.message : String(error)
        });
        throw error;
      }

      currentId = this.getSingleNext(node.id);
    }
  }

  private async executeLoop(node: z.infer<typeof loopNodeSchema>, context: ExecutionContext): Promise<string | null> {
    const startedAt = new Date().toISOString();
    const items = ensureArray(resolveVariableReference(node.config.dataVariable, context));
    const { bodyStart, next } = this.getLoopTargets(node.id);

    if (!bodyStart) {
      throw new Error(`Loop node ${node.id} does not have a body target`);
    }

    for (let index = 0; index < items.length; index += 1) {
      setVariable(context, node.config.itemVariable, items[index]);
      setVariable(context, node.config.indexVariable, index);
      await this.executePath(bodyStart, context, next);
    }

    context.traces.push({
      nodeId: node.id,
      nodeType: node.type,
      status: "succeeded",
      startedAt,
      endedAt: new Date().toISOString(),
      output: { iterations: items.length }
    });

    return next;
  }
}

type FlatExportTarget = {
  dataVariable?: string;
  format: "json" | "xlsx";
  filename: string;
  outputVariable?: string;
  options: ExportFileOptions;
};

type FlattenedWorkflow = {
  items: unknown[];
  itemVariable: string;
  indexVariable: string;
  bodyWorkflow: WorkflowDefinition;
  exportTarget: FlatExportTarget;
  postWorkflow?: WorkflowDefinition;
  sharedVariables: Record<string, unknown>;
  dataVariableName?: string;
};

function getDefaultNextNodeId(workflow: WorkflowDefinition, id: string): string | null {
  const nodeIndex = workflow.nodes.findIndex((node) => node.id === id);
  if (nodeIndex === -1 || nodeIndex === workflow.nodes.length - 1) {
    return null;
  }
  return workflow.nodes[nodeIndex + 1]?.id ?? null;
}

function getOutgoingEdges(workflow: WorkflowDefinition, id: string): WorkflowEdge[] {
  return workflow.edges.filter((edge) => edge.from === id);
}

function getSingleNextNodeId(workflow: WorkflowDefinition, id: string): string | null {
  const edges = getOutgoingEdges(workflow, id);
  if (edges.length === 0) {
    return getDefaultNextNodeId(workflow, id);
  }
  if (edges.length > 1) {
    throw new Error(`Node ${id} has multiple outgoing edges and cannot be flattened`);
  }
  return edges[0]?.to ?? null;
}

function collectBodyNodeIds(workflow: WorkflowDefinition, startId: string, stopBeforeId: string | null): Set<string> {
  const collected = new Set<string>();
  let currentId: string | null = startId;

  while (currentId && currentId !== stopBeforeId) {
    if (collected.has(currentId)) {
      throw new Error(`Flat mode does not support cycles inside loop body: ${currentId}`);
    }
    const node = workflow.nodes.find((item) => item.id === currentId);
    if (!node) {
      throw new Error(`Unknown node ${currentId} while flattening workflow`);
    }
    if (node.type === "loop") {
      throw new Error("Flat mode does not support nested loops in v1");
    }
    collected.add(currentId);
    currentId = getSingleNextNodeId(workflow, currentId);
  }

  return collected;
}

function buildLinearSubWorkflow(
  workflow: WorkflowDefinition,
  startId: string | null,
  idSuffix: string,
  nameSuffix: string
): WorkflowDefinition | undefined {
  if (!startId) {
    return undefined;
  }

  const nodeIds = collectBodyNodeIds(workflow, startId, null);
  const nodes = workflow.nodes.filter((node) => nodeIds.has(node.id)).map((node) => cloneJson(node));
  const edges = workflow.edges.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to)).map((edge) => cloneJson(edge));

  return {
    id: `${workflow.id}-${idSuffix}`,
    name: `${workflow.name} ${nameSuffix}`,
    startNodeId: startId,
    variables: cloneJson(workflow.variables),
    nodes,
    edges,
    output: cloneJson(workflow.output)
  };
}

function getMultiLinkItems(node: z.infer<typeof multiLinkNodeSchema>, workflow: WorkflowDefinition): unknown[] {
  const tempContext: ExecutionContext = {
    runId: "flat_compile",
    workflow,
    variables: cloneJson(workflow.variables),
    traces: [],
    outputs: { files: [], exports: [] },
    emailEvents: [],
    outputDirectory: resolve(workflow.output.directory)
  };

  return node.config.config.parameters.map((parameter) =>
    node.config.config.template.replaceAll(`{{${node.config.config.parameterName}}}`, interpolateTemplate(parameter, tempContext))
  );
}

function getExportTarget(workflow: WorkflowDefinition, bodyNodeIds: Set<string>, nextId: string | null): FlatExportTarget {
  const nextNode = nextId ? workflow.nodes.find((node) => node.id === nextId) : undefined;
  if (nextNode?.type === "export-file") {
    return {
      dataVariable: nextNode.config.dataVariable,
      format: nextNode.config.format,
      filename: nextNode.config.filename,
      outputVariable: nextNode.config.outputVariable,
      options: nextNode.config.options
    };
  }

  const bodyExport = workflow.nodes.find((node) => bodyNodeIds.has(node.id) && node.type === "export-file");
  if (bodyExport?.type === "export-file") {
    return {
      dataVariable: bodyExport.config.dataVariable,
      format: bodyExport.config.format,
      filename: bodyExport.config.filename,
      outputVariable: bodyExport.config.outputVariable,
      options: bodyExport.config.options
    };
  }

  return {
    format: "json",
    filename: `${workflow.id}-flat-{{__runId}}`,
    options: exportFileOptionsSchema.parse({})
  };
}

export function flattenWorkflowDefinition(workflow: WorkflowDefinition): FlattenedWorkflow {
  const multiLinkNode = workflow.nodes.find((node) => node.type === "multi-link");
  const loopNode = workflow.nodes.find((node) => node.type === "loop");

  if (!multiLinkNode || !loopNode || multiLinkNode.type !== "multi-link" || loopNode.type !== "loop") {
    throw new Error("Flat mode requires a flattenable workflow with multi-link + loop");
  }

  if (loopNode.config.dataVariable !== multiLinkNode.config.outputVariable) {
    throw new Error("Flat mode requires the loop input to come directly from the multi-link output");
  }

  const loopEdges = getOutgoingEdges(workflow, loopNode.id);
  const bodyStart = loopEdges.find((edge) => edge.label === "body")?.to ?? getDefaultNextNodeId(workflow, loopNode.id);
  const nextId = loopEdges.find((edge) => edge.label === "next")?.to ?? null;

  if (!bodyStart) {
    throw new Error("Flat mode could not find the loop body start");
  }

  const bodyNodeIds = collectBodyNodeIds(workflow, bodyStart, nextId);
  const bodyNodes = workflow.nodes.filter((node) => bodyNodeIds.has(node.id)).map((node) => cloneJson(node));
  const bodyEdges = workflow.edges.filter((edge) => bodyNodeIds.has(edge.from) && bodyNodeIds.has(edge.to)).map((edge) => cloneJson(edge));
  const nextNode = nextId ? workflow.nodes.find((node) => node.id === nextId) : undefined;
  const exportTarget = getExportTarget(workflow, bodyNodeIds, nextId);
  const postStartId = nextNode?.type === "export-file" ? getSingleNextNodeId(workflow, nextNode.id) : nextId;
  const postWorkflow = buildLinearSubWorkflow(workflow, postStartId, "flat-post", "Flat Post");

  return {
    items: getMultiLinkItems(multiLinkNode, workflow),
    itemVariable: loopNode.config.itemVariable,
    indexVariable: loopNode.config.indexVariable,
    bodyWorkflow: {
      id: `${workflow.id}-flat-body`,
      name: `${workflow.name} Flat Body`,
      startNodeId: bodyStart,
      variables: cloneJson(workflow.variables),
      nodes: bodyNodes,
      edges: bodyEdges,
      output: cloneJson(workflow.output)
    },
    exportTarget,
    postWorkflow,
    sharedVariables: {
      [multiLinkNode.config.outputVariable]: getMultiLinkItems(multiLinkNode, workflow)
    },
    dataVariableName: exportTarget.dataVariable
  };
}

function getProfileDefaults(profile: FlatRunProfile) {
  switch (profile) {
    case "aggressive":
      return { concurrency: 8, retries: 0, itemTimeoutMs: 60_000 };
    case "balanced":
      return { concurrency: 5, retries: 1, itemTimeoutMs: 90_000 };
    case "safe":
    default:
      return { concurrency: 3, retries: 1, itemTimeoutMs: 120_000 };
  }
}

function classifyFlatError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("403") || message.includes("Forbidden")) {
    return "site_block";
  }
  if (message.includes("Timeout") || message.includes("timed out")) {
    return "timeout";
  }
  if (message.includes("Selector")) {
    return "selector_not_found";
  }
  if (message.includes("download")) {
    return "download_failed";
  }
  if (message.includes("export")) {
    return "export_failed";
  }
  return "unknown_error";
}

async function runWithConcurrency<TInput, TResult>(
  items: TInput[],
  concurrency: number,
  worker: (item: TInput, index: number) => Promise<TResult>
): Promise<TResult[]> {
  const results = new Array<TResult>(items.length);
  let nextIndex = 0;

  async function consume(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current]!, current);
    }
  }

  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, () => consume());
  await Promise.all(workers);
  return results;
}

async function writeFlatAggregate(
  summaryRunId: string,
  workflow: WorkflowDefinition,
  exportTarget: FlatExportTarget,
  results: FlatItemResult[],
  explicitOutputPath?: string
): Promise<ExportedOutputFile> {
  const tempContext: ExecutionContext = {
    runId: summaryRunId,
    workflow,
    variables: {},
    traces: [],
    outputs: { files: [], exports: [] },
    emailEvents: [],
    outputDirectory: resolve(workflow.output.directory)
  };

  const successfulRows = results.filter((item) => item.status === "succeeded").map((item) => item.output);
  const outputPath = explicitOutputPath
    ? resolve(explicitOutputPath)
    : buildOutputPath(tempContext, exportTarget.filename, exportTarget.format);

  mkdirSync(dirname(outputPath), { recursive: true });

  if (exportTarget.format === "xlsx") {
    const workbookBuffer = await buildExportWorkbookBuffer({
      rows: normalizeRows(successfulRows).map((row) => ({
        data: row
      }))
    });
    writeFileSync(outputPath, Buffer.from(workbookBuffer));
  } else {
    writeFileSync(
      outputPath,
      JSON.stringify(
        {
          workflowId: workflow.id,
          runId: summaryRunId,
          items: results
        },
        null,
        2
      ),
      "utf8"
    );
  }

  return {
    path: outputPath,
    dataVariable: exportTarget.dataVariable ?? "results",
    format: exportTarget.format,
    filename: outputPath.split(/[\\/]/).at(-1) ?? exportTarget.filename,
    outputVariable: exportTarget.outputVariable,
    data: normalizeRows(successfulRows),
    options: exportTarget.options
  };
}

export class FlatWorkflowRunner {
  constructor(
    private readonly workflow: WorkflowDefinition,
    private readonly options: FlatRunOptions = {}
  ) {}

  async run(): Promise<FlatExecutionSummary> {
    const flattened = flattenWorkflowDefinition(this.workflow);
    const runId = `flat_${randomUUID()}`;
    const profile = this.options.profile ?? "safe";
    const defaults = getProfileDefaults(profile);
    const concurrency = this.options.concurrency ?? defaults.concurrency;
    const browserPool = new BrowserPool();

    try {
      const results = await runWithConcurrency(flattened.items, concurrency, async (item, index) => {
        const startedAt = new Date().toISOString();
        let attempts = 0;

        while (attempts <= defaults.retries) {
          attempts += 1;
          const itemContext: ExecutionContext = {
            runId: `run_${randomUUID()}`,
            workflow: flattened.bodyWorkflow,
            variables: {
              ...cloneJson(flattened.bodyWorkflow.variables),
              ...cloneJson(flattened.sharedVariables),
              [flattened.itemVariable]: item,
              [flattened.indexVariable]: index
            },
            traces: [],
            outputs: { files: [], exports: [] },
            emailEvents: [],
            outputDirectory: resolve(flattened.bodyWorkflow.output.directory),
            browserPool,
            browserPoolKey: (() => {
              if (typeof item !== "string") {
                return this.workflow.id;
              }
              try {
                return new URL(item).hostname;
              } catch {
                return this.workflow.id;
              }
            })(),
            suppressExports: true,
            capturedExports: [],
            preferredHeadless: this.options.headless ?? true,
            allowHeadfulFallback: this.options.allowHeadfulFallback ?? true
          };

          try {
            const engine = new WorkflowEngine(flattened.bodyWorkflow, {
              headless: this.options.headless ?? true,
              allowHeadfulFallback: this.options.allowHeadfulFallback ?? true,
              sendEmail: this.options.sendEmail
            });
            const resultContext = await Promise.race([
              engine.runWithContext(itemContext),
              sleep(defaults.itemTimeoutMs).then(() => {
                throw new Error(`Item timed out after ${defaults.itemTimeoutMs}ms`);
              })
            ]);

            const output = (() => {
              if (flattened.dataVariableName) {
                const value = resolveVariableReference(flattened.dataVariableName, resultContext);
                if (Array.isArray(value) && value.length === 1) {
                  return value[0];
                }
                return value;
              }

              const captured = resultContext.capturedExports?.at(-1)?.data;
              return captured ?? resultContext.variables;
            })();

            const endedAt = new Date().toISOString();
            return {
              index,
              input: item,
              status: "succeeded" as const,
              startedAt,
              endedAt,
              durationMs: new Date(endedAt).getTime() - new Date(startedAt).getTime(),
              output,
              artifacts: resultContext.outputs.files,
              runId: resultContext.runId,
              traces: resultContext.traces,
              emailEvents: resultContext.emailEvents
            };
          } catch (error) {
            if (attempts <= defaults.retries) {
              await sleep(250 * attempts);
              continue;
            }

            const endedAt = new Date().toISOString();
            return {
              index,
              input: item,
              status: "failed" as const,
              startedAt,
              endedAt,
              durationMs: new Date(endedAt).getTime() - new Date(startedAt).getTime(),
              error: error instanceof Error ? error.message : String(error),
              errorType: classifyFlatError(error),
              artifacts: [],
              runId: `run_failed_${index}`,
              traces: []
            };
          }
        }

        throw new Error("Unreachable flat runner retry state");
      });

      const aggregateExport = await writeFlatAggregate(runId, this.workflow, flattened.exportTarget, results, this.options.outputPath);
      let postArtifacts: string[] = [];
      let postTraces: ExecutionTrace[] = [];
      let postEmailEvents: WorkflowEmailEvent[] = [];

      if (flattened.postWorkflow) {
        const successfulRows = results.filter((item) => item.status === "succeeded").map((item) => item.output);
        const postContext: ExecutionContext = {
          runId,
          workflow: flattened.postWorkflow,
          variables: {
            ...cloneJson(flattened.postWorkflow.variables),
            ...cloneJson(flattened.sharedVariables),
            ...(flattened.exportTarget.dataVariable ? { [flattened.exportTarget.dataVariable]: successfulRows } : {}),
            ...(flattened.exportTarget.outputVariable ? { [flattened.exportTarget.outputVariable]: aggregateExport.path } : {})
          },
          traces: [],
          emailEvents: [],
          outputs: {
            files: [aggregateExport.path],
            exports: [aggregateExport]
          },
          outputDirectory: resolve(flattened.postWorkflow.output.directory),
          preferredHeadless: this.options.headless ?? true,
          allowHeadfulFallback: this.options.allowHeadfulFallback ?? true
        };

        const engine = new WorkflowEngine(flattened.postWorkflow, {
          headless: this.options.headless ?? true,
          allowHeadfulFallback: this.options.allowHeadfulFallback ?? true,
          sendEmail: this.options.sendEmail
        });
        const resultContext = await engine.runWithContext(postContext);
        postArtifacts = resultContext.outputs.files.filter((filePath) => filePath !== aggregateExport.path);
        postTraces = resultContext.traces;
        postEmailEvents = resultContext.emailEvents ?? [];
      }

      const errorSummary = results
        .filter((item) => item.errorType)
        .reduce<Record<string, number>>((accumulator, item) => {
          const key = item.errorType!;
          accumulator[key] = (accumulator[key] ?? 0) + 1;
          return accumulator;
        }, {});

      return {
        workflowId: this.workflow.id,
        runId,
        mode: "flat",
        totalItems: results.length,
        succeeded: results.filter((item) => item.status === "succeeded").length,
        failed: results.filter((item) => item.status === "failed").length,
        skipped: 0,
        outputPath: aggregateExport.path,
        results,
        errorSummary,
        postArtifacts,
        postTraces,
        postEmailEvents,
        exportedOutputs: [aggregateExport]
      };
    } finally {
      await browserPool.closeAll();
    }
  }
}

export function parseWorkflowDefinition(raw: unknown): WorkflowDefinition {
  const compact = compactWorkflowSchema.safeParse(raw);
  if (compact.success) {
    return workflowDefinitionSchema.parse(compileCompactWorkflow(compact.data));
  }
  return workflowDefinitionSchema.parse(raw);
}
