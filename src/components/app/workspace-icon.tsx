import { cn } from "cn"

import { colorValue, tint } from "@/domain/colors"
import type { ColorToken } from "@/domain/types"

const SIZES = {
  xs: "size-5 text-[11px] rounded-[5px]",
  sm: "size-6 text-xs rounded-md",
  md: "size-8 text-base rounded-lg",
  lg: "size-11 text-2xl rounded-xl",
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
        color: colorValue(color),
      }}
    >
      {icon}
    </span>
  )
}
