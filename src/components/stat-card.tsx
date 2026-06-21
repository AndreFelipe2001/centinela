import * as React from "react"
import { cn } from "@/lib/utils"

interface StatCardProps extends React.ComponentProps<"div"> {
  label: string
  value: string | number
  description?: string
  icon?: React.ReactNode
}

function StatCard({
  className,
  label,
  value,
  description,
  icon,
  ...props
}: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      className={cn(
        "flex flex-col gap-1 rounded-2xl border border-border/90 bg-card/88 p-4 shadow-sm",
        className
      )}
      {...props}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        {icon && (
          <span className="text-muted-foreground/60">{icon}</span>
        )}
      </div>
      <strong className="text-3xl font-bold tracking-tight text-foreground">
        {value}
      </strong>
      {description && (
        <small className="text-sm text-muted-foreground">
          {description}
        </small>
      )}
    </div>
  )
}

export { StatCard }
