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

  return (
    <AlertDialog open={!!confirm} onOpenChange={(open) => !open && close()}>
      <AlertDialogContent>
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
