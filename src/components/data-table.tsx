import * as React from "react"
import { cn } from "@/lib/utils"

interface Column<T> {
  key: string
  header: string
  cell: (item: T) => React.ReactNode
  className?: string
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  emptyMessage?: string
  minWidth?: string
}

function DataTable<T extends { id: string }>({
  columns,
  data,
  emptyMessage = "No hay datos disponibles.",
  minWidth = "400px",
}: DataTableProps<T>) {
  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table
        className="w-full border-collapse text-sm"
        style={{ minWidth }}
      >
        <thead>
          <tr className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn("px-2.5 py-2.5 text-left", col.className)}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr
              key={item.id}
              className="border-b border-border transition-colors hover:bg-secondary/50"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn("px-2.5 py-2.5", col.className)}
                >
                  {col.cell(item)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export { DataTable }
export type { Column }
