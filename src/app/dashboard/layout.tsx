import type { Metadata } from "next";
import { AppSidebar } from "@/components/dashboard/sidebar/app-sidebar";
import DashboardHeader from "@/components/dashboard/shell/DashboardHeader";
import "@/styles/globals.css";
import { cookies } from "next/headers";
import { SidebarProvider } from "@/components/ui/sidebar";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getDashboardUser } from "@/utils/dashboardAuth";
import { getSiteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
};

// Same "theme" cookie as the main site — rendered server-side so the saved
// theme is applied before first paint, without any pre-hydration <script>.
async function getThemeClass(): Promise<"light" | "dark" | ""> {
  try {
    const stored = (await cookies()).get("theme")?.value
    return stored === "light" || stored === "dark" ? stored : ""
  } catch {
    return ""
  }
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const themeClass = await getThemeClass()
  const user = await getDashboardUser()

  return (
    <html lang="en" suppressHydrationWarning className={themeClass || undefined}>
      <body>
        <ThemeProvider>
          <TooltipProvider>
            <SidebarProvider>
              <AppSidebar role={user.role} />
              <main className="w-full">
                <DashboardHeader />
                <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">{children}</div>
              </main>
              <Toaster />
            </SidebarProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
