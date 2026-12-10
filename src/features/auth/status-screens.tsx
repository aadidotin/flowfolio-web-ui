import { CloudOffIcon, Loader2Icon, RotateCwIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { LatticeLogo } from "./auth-layout"

/** Shown while the stored session is checked at start-up. */
export function FullPageSpinner() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex h-svh flex-col items-center justify-center gap-4 bg-background"
    >
      <LatticeLogo />
      <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
    </div>
  )
}

/** The server didn't answer at start-up. The session is kept, so Retry signs back in. */
export function ServerUnreachable({
  onRetry,
}: {
  onRetry: () => Promise<void>
}) {
  const [retrying, setRetrying] = useState(false)
  return (
    <div className="flex h-svh items-center justify-center bg-background p-6">
      <div className="flex max-w-sm flex-col items-center text-center">
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <CloudOffIcon className="size-5" />
        </div>
        <h1 className="text-base font-semibold">Can't reach the server</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Lattice couldn't connect to its server. Check your internet connection
          and try again. You're still signed in.
        </p>
        <Button
          className="mt-5"
          disabled={retrying}
          onClick={() => {
            setRetrying(true)
            void onRetry().finally(() => setRetrying(false))
          }}
        >
          {retrying ? (
            <Loader2Icon className="animate-spin" />
          ) : (
            <RotateCwIcon />
          )}
          Try again
        </Button>
      </div>
    </div>
  )
}
