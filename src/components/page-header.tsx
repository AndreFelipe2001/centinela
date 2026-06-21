import * as React from "react"
import { cn } from "@/lib/utils"

interface PageHeaderProps extends React.ComponentProps<"header"> {
  title: string
  description?: string
  actions?: React.ReactNode
}

function PageHeader({
  className,
  title,
  description,
  actions,
  ...props
}: PageHeaderProps) {
  return (
    <header
      data-slot="page-header"
      className={cn(
        "mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center",
        className
      )}
      {...props}
    >
      <div className="min-w-0">
        <h2 className="text-xl font-bold text-foreground">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  )
}

export { PageHeader }
