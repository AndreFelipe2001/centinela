import * as React from "react"
import { cn } from "@/lib/utils"

interface PanelProps extends React.ComponentProps<"div"> {
  compact?: boolean
}

function Panel({
  className,
  compact,
  children,
  ...props
}: PanelProps) {
  return (
    <div
      data-compact={compact ? "true" : undefined}
      className={cn(
        "rounded-2xl border border-border/90 bg-card/88 p-5 shadow-sm",
        "data-[compact=true]:p-3.5",
        "flex min-h-[calc(100dvh-7rem)] flex-col",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { Panel }
