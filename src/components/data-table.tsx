import * as React from "react"
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type SortingState,
  type ColumnDef,
} from "@tanstack/react-table"
import { cn } from "@/lib/utils"
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react"

interface Column<T> {
  key: string
  header: string
  cell: (item: T) => React.ReactNode
  className?: string
  enableSorting?: boolean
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
  const [sorting, setSorting] = React.useState<SortingState>([])

  const columnDefs: ColumnDef<T>[] = React.useMemo(
    () =>
      columns.map((col) => ({
        id: col.key,
        header: ({ column }) => {
          const canSort = col.enableSorting ?? true
          if (!canSort) return <>{col.header}</>
          const sorted = column.getIsSorted()
          return (
            <button
              type="button"
              onClick={() => column.toggleSorting(sorted === "asc")}
              className="inline-flex items-center gap-1 text-left"
            >
              {col.header}
              {sorted === "asc" ? (
                <ArrowUp className="size-3" />
              ) : sorted === "desc" ? (
                <ArrowDown className="size-3" />
              ) : (
                <ArrowUpDown className="size-3 opacity-40" />
              )}
            </button>
          )
        },
        accessorFn: (row) => row[col.key as keyof T],
        cell: ({ row }) => col.cell(row.original),
        enableSorting: col.enableSorting ?? true,
      })),
    [columns],
  )

  const table = useReactTable<T>({
    data,
    columns: columnDefs,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-8 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border/80 bg-card shadow-xs">
      <table className="w-full border-collapse" style={{ minWidth }}>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id} className="border-b border-border/60">
              {headerGroup.headers.map((header) => (
                <th
                  key={header.id}
                  className={cn(
                    "px-2.5 py-2 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground",
                    columns.find((c) => c.key === header.id)?.className,
                  )}
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className="border-b border-border/40 transition-colors last:border-0 hover:bg-muted/40"
            >
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  className={cn(
                    "px-2.5 py-1.5 text-sm",
                    columns.find((c) => c.key === cell.column.id)?.className,
                  )}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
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
