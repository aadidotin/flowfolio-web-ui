import { createBrowserRouter } from "react-router"

import { AppShell } from "@/components/app/app-shell"
import { WorkspacePage } from "@/features/workspace/workspace-page"
import { DashboardPage } from "@/pages/dashboard-page"
import { NotFoundPage } from "@/pages/not-found-page"
import { SettingsPage } from "@/pages/settings-page"
import { TemplatesPage } from "@/pages/templates-page"
import { WorkspaceListPage } from "@/pages/workspace-list-page"

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      {
        path: "workspaces",
        element: <WorkspaceListPage key="active" filter="active" />,
      },
      {
        path: "starred",
        element: <WorkspaceListPage key="starred" filter="starred" />,
      },
      {
        path: "archived",
        element: <WorkspaceListPage key="archived" filter="archived" />,
      },
      { path: "templates", element: <TemplatesPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "w/:workspaceId", element: <WorkspacePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
])
