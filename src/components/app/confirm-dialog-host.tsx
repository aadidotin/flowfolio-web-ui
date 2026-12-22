import { useRef } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useUIStore } from "@/store/ui-store"

/** Single app-wide confirmation dialog, used only for destructive actions. */
export function ConfirmDialogHost() {
  const confirm = useUIStore((s) => s.confirm)
  const close = useUIStore((s) => s.closeConfirm)
  // Kept from opening: the request is gone by the time the dialog closes.
  const returnFocus = useRef<HTMLElement | null>(null)

  return (
    <AlertDialog open={!!confirm} onOpenChange={(open) => !open && close()}>
      <AlertDialogContent
        onOpenAutoFocus={() => {
          returnFocus.current = confirm?.returnFocus ?? null
        }}
        onCloseAutoFocus={() => returnFocus.current?.focus()}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
          {confirm?.description && (
            <AlertDialogDescription>
              {confirm.description}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={confirm?.destructive ? "destructive" : "default"}
            onClick={() => {
              confirm?.onConfirm()
              close()
            }}
          >
            {confirm?.confirmLabel ?? "Confirm"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
