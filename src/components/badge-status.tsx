import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeStatusVariants = cva(
  "inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap",
  {
    variants: {
      variant: {
        green: "bg-[#d7efdd] text-[#205431]",
        gray: "bg-[#eaeeea] text-[#546158]",
        orange: "bg-[#f4e4c6] text-[#87590d]",
        red: "bg-[#f6d8d3] text-[#84281e]",
        blue: "bg-[#d8e5f6] text-[#1d4e87]",
      },
    },
    defaultVariants: {
      variant: "gray",
    },
  }
)

interface BadgeStatusProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeStatusVariants> {}

function BadgeStatus({
  className,
  variant,
  ...props
}: BadgeStatusProps) {
  return (
    <span
      data-slot="badge-status"
      className={cn(badgeStatusVariants({ variant }), className)}
      {...props}
    />
  )
}

export { BadgeStatus, badgeStatusVariants }
