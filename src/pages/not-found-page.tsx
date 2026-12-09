import { CompassIcon } from "lucide-react"
import { Link } from "react-router"

import { Page } from "@/components/app/app-shell"
import { EmptyState } from "@/components/app/empty-state"
import { Button } from "@/components/ui/button"

export function NotFoundPage() {
  return (
    <Page title="Not found">
      <EmptyState
        icon={CompassIcon}
        title="This page doesn’t exist"
        description="The link may be broken or the page may have moved."
        action={
          <Button asChild variant="outline">
            <Link to="/">Back to dashboard</Link>
          </Button>
        }
      />
    </Page>
  )
}
