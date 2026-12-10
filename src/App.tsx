import { RouterProvider } from "react-router/dom"

import { Toaster } from "@/components/ui/sonner"
import { router } from "@/router"

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      {/* Here rather than in AppShell, so the sign-in pages can toast too. */}
      <Toaster position="bottom-right" />
    </>
  )
}

export default App
