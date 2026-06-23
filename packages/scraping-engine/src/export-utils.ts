import ExcelJS from "exceljs"

export type NormalizedExportRow = Record<string, unknown>

export type PersistedRowStatus = "new" | "updated" | "unchanged"

export type PersistedExportRow = {
  data: NormalizedExportRow
  status?: PersistedRowStatus
  changedFields?: string[]
}

const NEW_FILL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "E8F5E9" },
}

const UPDATED_FILL = {
  type: "pattern" as const,
  pattern: "solid" as const,
  fgColor: { argb: "FFF8E1" },
}

function sanitizeCellValue(value: unknown): string | number | boolean | null {
  if (value === undefined || value === null) {
    return null
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value
  }

  return JSON.stringify(value)
}

export function normalizeRows(data: unknown): NormalizedExportRow[] {
  const rows = Array.isArray(data) ? data : data === undefined || data === null ? [] : [data]

  return rows.map((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      return Object.fromEntries(
        Object.entries(row).map(([key, value]) => [
          key,
          value !== null && typeof value === "object" ? JSON.stringify(value) : value,
        ])
      )
    }

    return { value: row }
  })
}

export async function buildExportWorkbookBuffer(options: {
  rows: PersistedExportRow[]
  statusColumn?: string
  highlightUpdatedCells?: boolean
  includeDiffStatus?: boolean
}) {
  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet("Data")

  const statusColumn = options.statusColumn?.trim() || "Estado registro"
  const allColumnNames = Array.from(
    new Set(options.rows.flatMap((row) => Object.keys(row.data)))
  )

  const headers = options.includeDiffStatus ? [statusColumn, ...allColumnNames] : allColumnNames
  worksheet.addRow(headers)
  worksheet.getRow(1).font = { bold: true }

  for (const exportRow of options.rows) {
    const values = allColumnNames.map((column) => sanitizeCellValue(exportRow.data[column]))
    const rowValues = options.includeDiffStatus ? [mapStatusLabel(exportRow.status), ...values] : values
    const row = worksheet.addRow(rowValues)

    if (options.includeDiffStatus && exportRow.status === "new") {
      row.eachCell((cell) => {
        cell.fill = NEW_FILL
      })
    }

    if (options.includeDiffStatus && options.highlightUpdatedCells && exportRow.status === "updated") {
      const changed = new Set(exportRow.changedFields ?? [])
      for (const field of changed) {
        const fieldIndex = allColumnNames.indexOf(field)
        if (fieldIndex < 0) continue
        const excelColumnIndex = options.includeDiffStatus ? fieldIndex + 2 : fieldIndex + 1
        row.getCell(excelColumnIndex).fill = UPDATED_FILL
      }
      if (options.includeDiffStatus) {
        row.getCell(1).fill = UPDATED_FILL
      }
    }
  }

  worksheet.columns = headers.map((header) => ({
    header,
    key: header,
    width: Math.max(18, header.length + 4),
  }))

  return workbook.xlsx.writeBuffer()
}

function mapStatusLabel(status: PersistedRowStatus | undefined) {
  switch (status) {
    case "new":
      return "Nuevo"
    case "updated":
      return "Actualizado"
    case "unchanged":
      return "Igual"
    default:
      return ""
  }
}
