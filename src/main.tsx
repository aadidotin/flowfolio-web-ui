import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { bootstrapSession } from "@/features/auth/auth-store"
import "@/features/auth/tab-sync"
import "@/features/auth/sign-out-cleanup"
import "@/data/sync-wiring"

// Module level, not in an effect: StrictMode runs effects twice, which would
// send the same refresh token twice and get the session revoked.
void bootstrapSession()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>
)
