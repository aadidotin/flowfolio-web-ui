import { createBrowserRouter } from "react-router"

import { AppShell } from "@/components/app/app-shell"
import { RedirectIfAuthenticated, RequireAuth } from "@/features/auth/guards"
import { WorkspacePage } from "@/features/workspace/workspace-page"
import { DashboardPage } from "@/pages/dashboard-page"
import { ForgotPasswordPage } from "@/pages/forgot-password-page"
import { InvitePage } from "@/pages/invite-page"
import { LoginPage } from "@/pages/login-page"
import { NotFoundPage } from "@/pages/not-found-page"
import { RegisterPage } from "@/pages/register-page"
import { ResetPasswordPage } from "@/pages/reset-password-page"
import { SettingsPage } from "@/pages/settings-page"
import { TemplatesPage } from "@/pages/templates-page"
import { VerifyEmailPage } from "@/pages/verify-email-page"
import { WorkspaceListPage } from "@/pages/workspace-list-page"

export const router = createBrowserRouter([
  // Signed-out pages, outside the app shell.
  {
    element: <RedirectIfAuthenticated />,
    children: [
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      // The sign-up's emailed code (the account is created once it's entered).
      { path: "verify-email", element: <VerifyEmailPage /> },
    ],
  },
  // Joining from an invite link: works signed in or out.
  { path: "invite/:token", element: <InvitePage /> },
  // Password reset by email: also works signed in or out.
  { path: "forgot-password", element: <ForgotPasswordPage /> },
  { path: "reset-password", element: <ResetPasswordPage /> },
  // Everything else needs a signed-in user.
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          {
            path: "workspaces",
            element: <WorkspaceListPage key="active" filter="active" />,
          },
          {
            path: "shared",
            element: <WorkspaceListPage key="shared" filter="shared" />,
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
    ],
  },
])
