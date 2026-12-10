import { RotateCwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { loadWorkspaceList } from "@/data/loaders"

export function WorkspaceListError() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-dashed px-4 py-5 text-sm text-muted-foreground">
      Couldn't load your workspaces.
      <Button
        variant="outline"
        size="sm"
        onClick={() => void loadWorkspaceList()}
      >
        <RotateCwIcon /> Retry
      </Button>
    </div>
  )
}
