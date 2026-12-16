import { cn } from "cn"

import { ink, tint } from "@/domain/colors"
import type { ColorToken } from "@/domain/types"

const SIZES = {
  xs: "size-5 text-[11px] rounded-[3px]",
  sm: "size-6 text-xs rounded-[4px]",
  md: "size-8 text-base rounded-[5px]",
  lg: "size-11 text-2xl rounded-[7px]",
}

export function WorkspaceIcon({
  icon,
  color,
  size = "sm",
  className,
}: {
  icon: string
  color: ColorToken
  size?: keyof typeof SIZES
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center leading-none ring-1 ring-inset",
        SIZES[size],
        className
      )}
      style={{
        background: tint(color, 16),
        // ring colour via CSS var used by Tailwind's ring utilities
        ["--tw-ring-color" as string]: tint(color, 28),
        color: ink(color, 80),
      }}
    >
      {icon}
    </span>
  )
}
