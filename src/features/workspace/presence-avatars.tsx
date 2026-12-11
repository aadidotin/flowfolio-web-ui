import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@/components/ui/avatar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { memberColor } from "@/domain/colors"
import { peopleOnline, usePresenceClock } from "@/live/presence"

const SHOWN = 3

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?"

/** Who else is here right now, each ringed in their colour. */
export function PresenceAvatars() {
  usePresenceClock()
  const people = peopleOnline()
  if (!people.length) return null
  const extra = people.length - SHOWN
  return (
    <AvatarGroup aria-label="People here now" className="mr-1">
      {people.slice(0, SHOWN).map((p) => {
        const label = `${p.fullName} · ${p.editing ? "editing" : "viewing"}`
        return (
          <Tooltip key={p.userId}>
            <TooltipTrigger asChild>
              <Avatar
                size="sm"
                aria-label={label}
                className="ring-2!"
                style={{ ["--tw-ring-color" as string]: memberColor(p.color) }}
              >
                <AvatarFallback
                  className="text-[10px] font-medium text-white"
                  style={{ background: memberColor(p.color) }}
                >
                  {initials(p.fullName)}
                </AvatarFallback>
              </Avatar>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        )
      })}
      {extra > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <AvatarGroupCount className="size-6 text-[10px]">
              +{extra}
            </AvatarGroupCount>
          </TooltipTrigger>
          <TooltipContent>
            {people
              .slice(SHOWN)
              .map((p) => p.fullName)
              .join(", ")}
          </TooltipContent>
        </Tooltip>
      )}
    </AvatarGroup>
  )
}
