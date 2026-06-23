import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { basename, dirname, resolve } from "node:path"
import { Prisma, type Flow } from "@prisma/client"
import { createId } from "@centinela/scraping-engine/packages/shared/src/platform"
import {
  buildExportWorkbookBuffer,
  normalizeRows,
  type PersistedExportRow,
} from "@centinela/scraping-engine/src/export-utils"
import type { ExportedOutputFile, WorkflowEmailEvent } from "@centinela/scraping-engine/src/workflow-engine"
import { prisma } from "@/lib/prisma"

type JsonRecord = Record<string, unknown>

type PersistedExportMeta = {
  datasetId?: string
  datasetVersionId?: string
  persisted: boolean
  downloadSource: "file" | "database"
  cleanupPolicy: "never" | "when_persisted_or_emailed"
  compareBy: string[]
  diffEnabled: boolean
  statusColumn: string
  highlightUpdatedCells: boolean
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return "null"
  if (typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`

  return `{${Object.keys(value as Record<string, unknown>)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
    .join(",")}}`
}

function buildRowKey(row: JsonRecord, compareBy: string[]) {
  const values = compareBy.map((field) => {
    if (!(field in row) || row[field] === undefined || row[field] === null || row[field] === "") {
      throw new Error(`La columna clave "${field}" es obligatoria para comparar registros exportados.`)
    }

    return row[field]
  })

  return stableStringify(values)
}

function collectChangedFields(previous: JsonRecord, current: JsonRecord, compareBy: string[]) {
  const compareSet = new Set(compareBy)
  const keys = new Set([...Object.keys(previous), ...Object.keys(current)])
  const changed: string[] = []

  for (const key of keys) {
    if (compareSet.has(key)) {
      continue
    }

    if (stableStringify(previous[key]) !== stableStringify(current[key])) {
      changed.push(key)
    }
  }

  return changed
}

function toPersistedMeta(output: ExportedOutputFile): PersistedExportMeta {
  return {
    persisted: false,
    downloadSource: output.options.download.source,
    cleanupPolicy: output.options.cleanup.deleteFileAfterRun,
    compareBy: output.options.persist.compareBy,
    diffEnabled: output.options.diff.enabled,
    statusColumn: output.options.diff.statusColumn,
    highlightUpdatedCells: output.options.diff.highlightUpdatedCells,
  }
}

export async function persistExportOutputsForRun(options: {
  flow: Flow
  runId: string
  exportedOutputs: ExportedOutputFile[]
}) {
  const metadataByPath = new Map<string, PersistedExportMeta>()

  for (const output of options.exportedOutputs) {
    const meta = toPersistedMeta(output)

    if (!output.options.persist.enabled) {
      if (output.options.download.source === "database") {
        throw new Error(`El export "${output.dataVariable}" requiere persistencia en BD para descargar desde database.`)
      }

      metadataByPath.set(output.path, meta)
      continue
    }

    const rows = normalizeRows(output.data)
    const compareBy = output.options.persist.compareBy

    if (compareBy.length === 0) {
      throw new Error(`El export "${output.dataVariable}" debe definir "compareBy" cuando persist.enabled es true.`)
    }

    const columns = new Set(rows.flatMap((row) => Object.keys(row)))
    for (const field of compareBy) {
      if (!columns.has(field) && rows.length > 0) {
        throw new Error(`La columna "${field}" no existe en el export "${output.dataVariable}".`)
      }
    }

    const dataset = await prisma.flowExportDataset.upsert({
      where: {
        flowId_dataVariable_format: {
          flowId: options.flow.id,
          dataVariable: output.dataVariable,
          format: output.format,
        },
      },
      update: {},
      create: {
        id: createId("dataset"),
        flowId: options.flow.id,
        dataVariable: output.dataVariable,
        format: output.format,
      },
      include: {
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: {
            rows: true,
          },
        },
      },
    })

    const previousVersion = dataset.versions[0]
    const previousRowsMap = new Map(
      (previousVersion?.rows ?? []).map((row) => [row.rowKey, row])
    )

    const seenKeys = new Set<string>()
    const rowsToPersist: PersistedExportRow[] = rows.map((row) => {
      const rowKey = buildRowKey(row, compareBy)
      if (seenKeys.has(rowKey)) {
        throw new Error(`El export "${output.dataVariable}" contiene claves duplicadas para compareBy.`)
      }
      seenKeys.add(rowKey)

      const previousRow = previousRowsMap.get(rowKey)
      if (!previousRow) {
        return { data: row, status: "new", changedFields: [] }
      }

      const previousData = previousRow.data as JsonRecord
      const changedFields = collectChangedFields(previousData, row, compareBy)
      return {
        data: row,
        status: changedFields.length === 0 ? "unchanged" : "updated",
        changedFields,
      }
    })

    const nextVersionNumber = dataset.latestVersionNumber + 1
    const versionId = createId("dataset_version")

    await prisma.$transaction([
      prisma.flowExportDatasetVersion.create({
        data: {
          id: versionId,
          datasetId: dataset.id,
          runId: options.runId,
          versionNumber: nextVersionNumber,
          filename: output.filename,
          format: output.format,
          compareBy,
          diffEnabled: output.options.diff.enabled,
          statusColumn: output.options.diff.statusColumn,
          highlightUpdatedCells: output.options.diff.highlightUpdatedCells,
          rowCount: rowsToPersist.length,
          previousVersionId: previousVersion?.id,
        },
      }),
      prisma.flowExportRow.createMany({
        data: rowsToPersist.map((row, index) => ({
          id: createId("dataset_row"),
          datasetVersionId: versionId,
          rowIndex: index,
          rowKey: buildRowKey(row.data, compareBy),
          status: row.status ?? "unchanged",
          changedFields: row.changedFields ?? [],
          data: row.data as Prisma.InputJsonValue,
        })),
      }),
      prisma.flowExportDataset.update({
        where: { id: dataset.id },
        data: {
          latestVersionNumber: nextVersionNumber,
        },
      }),
    ])

    metadataByPath.set(output.path, {
      ...meta,
      datasetId: dataset.id,
      datasetVersionId: versionId,
      persisted: true,
    })
  }

  return metadataByPath
}

export async function rebuildExportWorkbooksWithDiff(
  persistedMetadata: Map<string, PersistedExportMeta>
) {
  for (const [filePath, meta] of persistedMetadata) {
    if (!meta.persisted || !meta.diffEnabled || !meta.datasetVersionId || !meta.datasetId) {
      continue
    }

    const version = await prisma.flowExportDatasetVersion.findUnique({
      where: { id: meta.datasetVersionId },
      include: {
        rows: { orderBy: { rowIndex: "asc" } },
      },
    })

    if (!version || version.format !== "xlsx") {
      continue
    }

    const persistedRows = version.rows.map((row) => ({
      data: row.data as JsonRecord,
      status: (row.status as PersistedExportRow["status"]) ?? "unchanged",
      changedFields: row.changedFields,
    }))

    const buffer = await buildExportWorkbookBuffer({
      rows: persistedRows,
      includeDiffStatus: true,
      statusColumn: meta.statusColumn,
      highlightUpdatedCells: meta.highlightUpdatedCells,
    })

    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, Buffer.from(buffer))
  }
}

export async function buildDownloadPayloadForArtifact(artifactId: string) {
  const artifact = await prisma.scrapingArtifact.findUnique({
    where: { id: artifactId },
    include: {
      datasetVersion: {
        include: {
          rows: {
            orderBy: { rowIndex: "asc" },
          },
        },
      },
    },
  })

  if (!artifact) {
    return null
  }

  const artifactData = (artifact.data ?? {}) as JsonRecord
  const filename =
    typeof artifactData.filename === "string" && artifactData.filename.length > 0
      ? artifactData.filename
      : basename(artifact.location)
  const downloadSource =
    artifactData.downloadSource === "database" || artifactData.downloadSource === "file"
      ? artifactData.downloadSource
      : "file"

  if (downloadSource === "database" && artifact.datasetVersion) {
    const persistedRows = artifact.datasetVersion.rows.map((row) => ({
      data: row.data as JsonRecord,
      status: (row.status as PersistedExportRow["status"]) ?? "unchanged",
      changedFields: row.changedFields,
    }))

    if (artifact.datasetVersion.format === "xlsx") {
      const buffer = await buildExportWorkbookBuffer({
        rows: persistedRows,
        includeDiffStatus: artifact.datasetVersion.diffEnabled,
        statusColumn: artifact.datasetVersion.statusColumn ?? "Estado registro",
        highlightUpdatedCells: artifact.datasetVersion.highlightUpdatedCells,
      })

      return {
        filename,
        contentType: artifact.contentType,
        bytes: Buffer.from(buffer),
      }
    }

    return {
      filename,
      contentType: artifact.contentType,
      bytes: Buffer.from(
        JSON.stringify(persistedRows.map((row) => row.data), null, 2),
        "utf8"
      ),
    }
  }

  if (!existsSync(artifact.location)) {
    return null
  }

  return {
    filename,
    contentType: artifact.contentType,
    bytes: readFileSync(artifact.location),
  }
}

export function cleanupExportFiles(options: {
  exportedOutputs: ExportedOutputFile[]
  persistedMetadata: Map<string, PersistedExportMeta>
  emailEvents: WorkflowEmailEvent[]
}) {
  const emailedPaths = new Set(
    options.emailEvents
      .filter((event) => event.status === "succeeded")
      .flatMap((event) => event.resolved.attachmentPaths.map((path) => resolve(path)))
  )

  for (const output of options.exportedOutputs) {
    const meta = options.persistedMetadata.get(output.path)
    if (!meta || meta.cleanupPolicy !== "when_persisted_or_emailed") {
      continue
    }

    const wasPersisted = meta.persisted
    const wasEmailed = emailedPaths.has(resolve(output.path))

    if (!wasPersisted && !wasEmailed) {
      continue
    }

    if (existsSync(output.path)) {
      unlinkSync(output.path)
    }
  }
}
