"use client"

import * as React from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

interface ModalWrapperProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  size?: "default" | "small" | "large"
}

function ModalWrapper({ open, onClose, title, children, size = "default" }: ModalWrapperProps) {
  React.useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => { document.body.style.overflow = "" }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        className={cn(
          "relative max-h-[92vh] w-full overflow-auto rounded-2xl bg-card p-5 shadow-lg",
          size === "small" && "max-w-[520px]",
          size === "default" && "max-w-[860px]",
          size === "large" && "max-w-[1080px]",
        )}
      >
        <button
          onClick={onClose}
          className="absolute right-3.5 top-3.5 flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-muted/80"
        >
          <X className="size-4" />
        </button>
        <h3 className="mb-4 text-lg font-bold text-foreground">{title}</h3>
        {children}
      </div>
    </div>
  )
}

export { ModalWrapper }
